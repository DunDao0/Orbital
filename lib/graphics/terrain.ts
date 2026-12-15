import { BufferGeometry, Float32BufferAttribute, Group, Material, Mesh, Vector3 } from "three";

type Height = (x: number, y: number, z: number) => number;
type Cell = { face: number; level: number; i: number; j: number; error: number };
type Tile = { mesh: Mesh; seen: number };

// Each basis is right-handed (U x V = outward). Adjacent faces share
// directions exactly, including where longitude wraps or a pole is visible.
export function cubeDirection(out: Vector3, face: number, u: number, v: number) {
  switch (face) {
    case 0: return out.set(1, v, -u).normalize();
    case 1: return out.set(-1, v, u).normalize();
    case 2: return out.set(u, 1, -v).normalize();
    case 3: return out.set(u, -1, v).normalize();
    case 4: return out.set(u, v, 1).normalize();
    default: return out.set(-u, v, -1).normalize();
  }
}

function tileGeometry(cell: Cell, steps: number, height: Height) {
  const { face, level, i, j } = cell;
  const side = 2 / (1 << level);
  const stride = steps + 1;
  const positions: number[] = [], indices: number[] = [];
  const p = new Vector3();
  for (let y = 0; y <= steps; y++) {
    for (let x = 0; x <= steps; x++) {
      cubeDirection(p, face, (i + x / steps) * side - 1, (j + y / steps) * side - 1);
      p.multiplyScalar(1 + height(p.x, p.y, p.z));
      positions.push(p.x, p.y, p.z);
      const a = y * stride + x;
      if (x && y) indices.push(a-stride-1, a-stride, a, a-stride-1, a, a-1);
    }
  }
  // Duplicate the rim so the skirts do not pull surface normals sideways.
  const edge = [0, steps, stride * stride - 1, steps * stride];
  const step = [1, stride, -1, -stride];
  const skirt = 1 - Math.min(.02, .00045 + (side / steps) ** 2);
  for (let k = 0; k < 4; k++) {
    for (let x = 0; x <= steps; x++) {
      const a = positions.length / 3;
      p.fromArray(positions, 3 * (edge[k] + step[k] * x));
      positions.push(p.x, p.y, p.z, p.x * skirt, p.y * skirt, p.z * skirt);
      if (x) indices.push(a-2, a-1, a, a, a-1, a+1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Unit-radius, camera-relative LOD in local space; never writes physical coordinates. */
export class TerrainTree {
  readonly group = new Group();
  private readonly tiles = new Map<number, Tile>();
  private readonly previous = new Vector3();
  private readonly center = new Vector3();
  private revision = 0;
  private projection = 0;
  private readonly material: Material;
  private readonly height: Height;
  private readonly budget: number;
  private readonly steps: number;

  constructor(material: Material, height: Height, budget: number) {
    this.material = material;
    this.height = height;
    this.budget = budget;
    this.steps = budget > 75 ? 24 : 16;
    this.group.visible = false;
  }

  get size() { return this.tiles.size; }

  invalidate() {
    this.projection = 0;
    this.tiles.forEach(({mesh}) => mesh.geometry.dispose());
    this.tiles.clear();
    this.group.clear();
  }

  update(eye: Vector3, focalPixels: number) {
    const r = eye.length();
    this.group.visible = r < 1.9 && r > 1;
    if (!this.group.visible) return false;
    if (this.projection === focalPixels && eye.distanceToSquared(this.previous) < Math.max(.0003, (r - 1) * .035) ** 2) return true;
    this.previous.copy(eye);
    this.projection = focalPixels;
    this.revision++;
    const cells: Cell[] = [];
    const add = (face: number, level: number, i: number, j: number) => {
      const span = 2 / (1 << level);
      const center = cubeDirection(this.center, face, (i+.5)*span-1, (j+.5)*span-1);
      const radius = span * .72;
      if (center.dot(eye) + r * radius < .85) return;
      const distance = Math.max(r - 1, center.distanceTo(eye) - radius);
      const error = level >= 9 ? 0 : focalPixels * span / (distance * this.steps);
      cells.push({face, level, i, j, error});
    };
    for (let face = 0; face < 6; face++) add(face, 0, 0, 0);
    while (cells.length + 3 <= this.budget) {
      let best = -1, score = 9;
      for (let k = 0; k < cells.length; k++) {
        if (cells[k].error > score) { best = k; score = cells[k].error; }
      }
      if (best < 0) break;
      const {face, level, i, j} = cells[best];
      cells.splice(best, 1);
      for (let k = 0; k < 4; k++) add(face, level+1, 2*i+(k&1), 2*j+(k>>1));
    }
    for (const cell of cells) {
      const key = (((cell.face * 10 + cell.level) * 512 + cell.i) * 512 + cell.j);
      let tile = this.tiles.get(key);
      if (!tile) {
        const mesh = new Mesh(tileGeometry(cell, this.steps, this.height), this.material);
        this.group.add(mesh);
        tile = {mesh, seen: this.revision};
      } else {
        tile.seen = this.revision;
        this.tiles.delete(key);
      }
      this.tiles.set(key, tile);
    }
    for (const [key, tile] of this.tiles) {
      tile.mesh.visible = tile.seen === this.revision;
      if (this.tiles.size > 2 * this.budget && !tile.mesh.visible) {
        this.group.remove(tile.mesh);
        tile.mesh.geometry.dispose();
        this.tiles.delete(key);
      }
    }
    return true;
  }

  dispose() {
    this.invalidate();
    this.group.removeFromParent();
  }
}
