import * as THREE from "three";
import { createAtlasPlanetMaterials } from "@/app/components/atlas/planetMaterials";
import type { AtlasQualityProfile, PlanetVisualProfile } from "@/app/components/atlas/planetVisualProfiles";
import { surfaceHeight, loadCloudMap, loadSurfaceMaps, loadMoonMaps, type EarthMaps, type MapState } from "./earthMaps";

/** One owner per visible globe. Geometry is shared by concentric cloud shells. */
export function buildGlobe(
  profile: PlanetVisualProfile, quality: AtlasQualityProfile, geometry: THREE.SphereGeometry,
  options: { maps: boolean; report?: (state: MapState) => void },
) {
  const layers = new THREE.Group();
  const materials = createAtlasPlanetMaterials(profile, quality);
  const globe = new THREE.Mesh(geometry, materials.surface);
  layers.add(globe);
  const sphere = (radius: number) => new THREE.SphereGeometry(radius, quality.sphereWidthSegments, quality.sphereHeightSegments);
  if (materials.ocean && profile.ocean) {
    const water = new THREE.Mesh(sphere(profile.ocean.radius), materials.ocean);
    water.renderOrder = 1;
    layers.add(water);
  }
  if (profile.clouds && materials.clouds.length) {
    const shell = sphere(profile.clouds.radius);
    materials.clouds.forEach((material, index) => {
      const cloud = new THREE.Mesh(shell, material);
      cloud.scale.setScalar(1 + index * .002);
      cloud.name = profile.id + "-cloud-" + index;
      cloud.renderOrder = 2 + index;
      layers.add(cloud);
    });
  }
  if (materials.atmosphere && profile.atmosphere) {
    const atmosphere = new THREE.Mesh(sphere(profile.atmosphere.atmosphereRadius), materials.atmosphere);
    atmosphere.name = profile.id + "-atmosphere";
    atmosphere.renderOrder = 8;
    layers.add(atmosphere);
  }
  if (materials.rings) layers.add(materials.rings);
  let heights: Uint8ClampedArray | undefined;
  const survey = profile.surface.survey;
  const heightAt = (x: number, y: number, z: number) => heights ? surfaceHeight(heights, x, y, z, survey) : undefined;
  function loadMaps() {
    if (!options.maps) return;
    if (profile.surface.cloudMap) return loadCloudMap(profile.id, materials.setMaps, options.report);
    if (profile.id === "moon") return loadMoonMaps(materials.setMaps);
    if (profile.id !== "earth" && !survey) return;
    return loadSurfaceMaps(profile.id, quality.cloudLayers > 0, applySurface, options.report);
  }
  function applySurface(maps: EarthMaps) {
    materials.setMaps(maps);
    if (heights === maps.heights) return;
    heights = maps.heights;
    const vertices = geometry.attributes.position;
    const direction = new THREE.Vector3();
    for (let i = 0; i < vertices.count; i++) {
      direction.fromBufferAttribute(vertices, i).normalize();
      const h = surfaceHeight(heights, direction.x, direction.y, direction.z, survey);
      vertices.setXYZ(i, direction.x * (1 + h), direction.y * (1 + h), direction.z * (1 + h));
    }
    vertices.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  return { layers, materials, globe, release: loadMaps(), heightAt };
}

export function disposeObject(object: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  object.traverse((part) => {
    if (part instanceof THREE.Sprite && part.name === "observer-cardinal-label") {
      part.material.map?.dispose();
      materials.add(part.material);
    }
    if (part instanceof THREE.Mesh || part instanceof THREE.Line || part instanceof THREE.Points) {
      geometries.add(part.geometry);
      const list = Array.isArray(part.material) ? part.material : [part.material];
      list.forEach((material: THREE.Material) => materials.add(material));
    }
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
