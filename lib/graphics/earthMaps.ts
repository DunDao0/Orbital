import * as THREE from "three";

export type EarthMaps = { color: THREE.Texture; relief: THREE.Texture; heights: Uint8ClampedArray };
export type MapState = "loading" | "ready" | "unavailable";
type Entry = { users: number; texture: THREE.Texture; ready: Promise<THREE.Texture> };
const cache = new Map<string, Entry>();

function acquire(filename: string, color: boolean) {
  let entry = cache.get(filename);
  if (!entry) {
    const texture = new THREE.Texture();
    texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    const ready = new THREE.ImageLoader().loadAsync("/atlas/" + filename).then((image) => {
      texture.image = image;
      texture.needsUpdate = true;
      return texture;
    });
    entry = { users: 0, texture, ready };
    cache.set(filename, entry);
  }
  const owned = entry;
  owned.users++;
  let released = false;
  return {
    ready: owned.ready,
    release: () => {
      if (released) return;
      released = true;
      if (--owned.users === 0) {
        cache.delete(filename);
        owned.texture.dispose();
      }
    },
  };
}

// The base pair is published atomically. Keep the coarse map if the optional
// upgrade fails. Late completions cannot attach to a different planet.
export function loadSurfaceMaps(body: string, high: boolean, publish: (maps: EarthMaps) => void, report?: (state: MapState) => void) {
  let active = true;
  const base = acquire(body + "/color-2048.webp", true);
  const field = acquire(body + "/relief.webp", false);
  let upgrade: ReturnType<typeof acquire> | undefined;
  report?.("loading");
  Promise.all([base.ready, field.ready]).then(([color, relief]) => {
    if (!active) return;
    const image = relief.image as HTMLImageElement;
    if (image.width !== 2048 || image.height !== 1024) throw new Error("Invalid elevation grid");
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Relief decoding unavailable");
    ctx.drawImage(image, 0, 0);
    const heights = ctx.getImageData(0, 0, 2048, 1024).data;
    publish({ color, relief, heights });
    report?.("ready");
    if (high) {
      upgrade = acquire(body + "/color-4096.webp", true);
      upgrade.ready.then((next) => {
        if (!active) return;
        publish({ color: next, relief, heights });
        base.release();
      }, () => { upgrade?.release(); });
    }
  }).catch(() => { if (active) report?.("unavailable"); });
  return () => {
    active = false;
    base.release();
    field.release();
    upgrade?.release();
  };
}

export function loadCloudMap(body: string, publish: (maps: Pick<EarthMaps, "color">) => void, report?: (state: MapState) => void) {
  const map = acquire(body + "/color-2048.webp", true);
  let active = true;
  report?.("loading");
  map.ready.then(color => {
    if (!active) return;
    publish({ color });
    report?.("ready");
  }, () => { if (active) report?.("unavailable"); });
  return () => {
    active = false;
    map.release();
  };
}

export function loadMoonMaps(publish: (maps: Pick<EarthMaps, "color" | "relief">) => void) {
  let active = true;
  const color = acquire("moon/color.webp", true);
  const relief = acquire("moon/relief.webp", false);
  Promise.all([color.ready, relief.ready]).then(([albedo, height]) => {
    if (active) publish({color: albedo, relief: height});
  }, () => { /* Retain the procedural Moon when either channel is absent. */ });
  return () => {
    active = false;
    color.release();
    relief.release();
  };
}

// Matching shader convention: north +Y, Greenwich +Z, east +X.
export function surfaceHeight(heights: Uint8ClampedArray, x: number, y: number, z: number, grid?: { radius: number; step: number; zero: number }) {
  const col = (Math.atan2(x, z) / (Math.PI * 2) + 0.5) * 2048 - 0.5;
  const row = THREE.MathUtils.clamp((0.5 - Math.asin(THREE.MathUtils.clamp(y, -1, 1)) / Math.PI) * 1024 - 0.5, 0, 1023);
  const i = Math.floor(col), j = Math.floor(row);
  const k = Math.min(j + 1, 1023);
  const a = (i + 2048) % 2048, b = (a + 1) % 2048;
  const upper = THREE.MathUtils.lerp(heights[4 * (j * 2048 + a) + 1], heights[4 * (j * 2048 + b) + 1], col - i);
  const lower = THREE.MathUtils.lerp(heights[4 * (k * 2048 + a) + 1], heights[4 * (k * 2048 + b) + 1], col - i);
  const green = THREE.MathUtils.lerp(upper, lower, row - j);
  return grid ? (green - grid.zero) * grid.step / grid.radius : green * 32 / 6_371_000;
}
