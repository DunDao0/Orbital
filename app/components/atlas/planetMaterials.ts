import * as THREE from "three";
import { transmissionTable } from "@/lib/graphics/atmosphere";
import type { EarthMaps } from "@/lib/graphics/earthMaps";
import { RING_FIELD, saturnRings } from "@/lib/graphics/rings";
import type { AtlasQualityProfile, PlanetAtmosphereProfile, PlanetCloudProfile, PlanetOceanProfile, PlanetSurfaceProfile, PlanetVisualProfile } from "./planetVisualProfiles";

type DynamicUniforms = {
  time: THREE.IUniform<number>;
  sunDirection: THREE.IUniform<THREE.Vector3>;
  globeColor: THREE.IUniform<THREE.Texture | null>;
  globeData: THREE.IUniform<THREE.Texture | null>;
  mapped: THREE.IUniform<boolean>;
  detail: THREE.IUniform<number>;
  cloudOpacity: THREE.IUniform<number>;
  localSun: THREE.IUniform<THREE.Vector3>;
};

export type AtlasPlanetMaterials = {
  rings?: ReturnType<typeof saturnRings>;
  surface: THREE.MeshStandardMaterial;
  ocean?: THREE.MeshPhysicalMaterial;
  clouds: THREE.ShaderMaterial[];
  atmosphere?: THREE.ShaderMaterial;
  setMaps: (maps: { color: EarthMaps["color"]; relief?: THREE.Texture }) => void;
  setCloudOpacity: (opacity: number) => void;
  update: (elapsedSeconds: number, cameraPosition: THREE.Vector3, sunDirection: THREE.Vector3) => void;
};

const SURFACE_VERTEX = `
varying vec3 vAtlasPosition;
varying mat3 vAtlasNormalMatrix;
`;

const NOISE = `
float ogeHash(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float ogeNoise(vec3 p) {
  vec3 c = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec3 e = vec3(1.,0.,0.);
  return mix(mix(mix(ogeHash(c),ogeHash(c+e),f.x),mix(ogeHash(c+e.yxz),ogeHash(c+e+e.yxz),f.x),f.y),
    mix(mix(ogeHash(c+e.yzx),ogeHash(c+e+e.yzx),f.x),mix(ogeHash(c+e.yxz+e.yzx),ogeHash(c+1.),f.x),f.y),f.z);
}
float weather(vec3 dir, float scale, vec3 flow, float coverage) {
  vec3 p = dir * scale + flow;
  p.xz += .48 * sin(dir.y*18.) * flow.zx;
  p.xz += 0.36 * vec2(sin(p.y * 2.1),cos(p.x * 1.8));
  float cloud = ogeNoise(p) * .49 + ogeNoise(p * 2.17 - flow.yzx * 2.8) * .27
    + ogeNoise(p * 5.3 + flow.zxy) * .16 + ogeNoise(p * 13.0) * .08;
  return smoothstep(coverage, coverage + .21, cloud);
}
`;

const PROCEDURAL_FRAGMENT = `
${NOISE}
${RING_FIELD}
uniform bool uRings;
uniform bool uMapped;
uniform bool uLunar;
uniform bool uRadar, uMDIS;
uniform float uSurveyScale;
uniform sampler2D uGlobeColor, uGlobeData;
uniform float uDetail, uCloudOpacity;
uniform vec3 uLocalSun;
uniform vec4 uWeather;
uniform vec2 uDrift;
vec2 globeUV(vec3 p) {
  return vec2(atan(p.x, p.z) * 0.15915494309 + .5, asin(clamp(p.y,-1.,1.)) * .31830988618 + .5);
}
vec4 globeSample(sampler2D field, vec2 uv) {
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= round(dx.x); dy.x -= round(dy.x);
  return textureGrad(field,uv,dx,dy);
}
varying vec3 vAtlasPosition;
varying mat3 vAtlasNormalMatrix;
uniform float uSeed;
uniform vec3 uStorm;
uniform float uCraters;
uniform float uSurfaceMode;
uniform float uMacroFrequency;
uniform float uRegionalFrequency;
uniform float uMicroFrequency;
uniform float uLandBias;
uniform float uLandDetailWeight;
uniform float uPolarIce;
uniform float uNormalStrength;
uniform float uCloudShadowStrength;
uniform float uTime;
uniform vec3 uPaletteA;
uniform vec3 uPaletteB;
uniform vec3 uPaletteC;
uniform vec3 uPaletteD;
uniform vec3 uOceanDeep;
uniform vec3 uOceanShallow;
uniform float uOceanRoughness;
uniform float uWaveStrength;

float atlasFbm(vec3 point) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int octave = 0; octave < 4; octave += 1) {
    sum += ogeNoise(point) * amplitude;
    point = point * 2.03 + vec3(19.19, 7.13, 31.73);
    amplitude *= 0.5;
  }
  return sum / 0.9375;
}

float atlasLandMask(vec3 position) {
  vec3 direction = normalize(position);
  direction *= uMacroFrequency;
  float continentalWaves = sin(direction.x * 4.4 + sin(direction.z * 3.7) * 1.45)
    + cos(direction.z * 4.1 + direction.y * 2.8)
    + sin(direction.y * 5.3 - direction.x * 1.9);
  float macro = 0.5 + continentalWaves * 0.105;
  float regional = atlasFbm(normalize(position) * uRegionalFrequency + uSeed * 0.37);
  float continent = mix(macro, regional, uLandDetailWeight);
  return uMapped ? globeSample(uGlobeData, globeUV(normalize(position))).r
    : smoothstep(uLandBias - 0.3, uLandBias + 0.3, continent);
}

float atlasCloudMask(vec3 position) {
  vec3 direction = normalize(position);
  if (uCloudShadowStrength * uCloudOpacity <= 0.) return 0.;
  float mu = dot(direction, uLocalSun);
  float distanceToShell = sqrt(mu*mu + uWeather.z*uWeather.z-1.)-mu;
  vec3 hit = normalize(direction + distanceToShell * uLocalSun);
  vec3 flow = vec3(uDrift, -uDrift.x*.41) * uTime;
  return weather(hit, uWeather.x, flow, uWeather.y) * uCloudOpacity * smoothstep(0.,.12,mu);
}

// Each impact fits inside a randomly offset sphere; the local field fades
// to zero before a cell boundary. No UV wrapping at the poles.
float impact(vec3 p) {
  float hash = ogeHash(floor(p) + uSeed);
  vec3 center = .32 + .36 * fract(hash*vec3(7.,31.,19.));
  float r = length(fract(p) - center) / (.065 + hash * .17);
  return smoothstep(.52,.97,r) - 1. + .46*(1.-smoothstep(.0,.27,abs(r-.98)));
}
vec3 mappedColor(vec3 direction) {
  vec2 uv = globeUV(direction);
  vec3 albedo = globeSample(uGlobeColor,uv).rgb;
  vec3 terrain = globeSample(uGlobeData,uv).rgb;
  if (uDetail > .001) {
    float regional = ogeNoise(direction * 335.) - .5;
    float grain = ogeNoise(direction * 2940. + regional) - .5;
    float exposed = smoothstep(.1,.63,terrain.g + .06 * regional);
    float canopy = smoothstep(.0,.065,albedo.g-albedo.r);
    float snow = smoothstep(.58,.85,albedo.b);
    float beach = (1.-smoothstep(.0,.01,terrain.g)) * (1.-snow) * (1.-canopy);
    vec3 soil = mix(albedo, vec3(.31,.26,.19), .13*beach);
    soil = mix(soil, vec3(.27,.24,.21), exposed*.22*(1.-snow));
    float detail = regional * (.25 + .3*canopy) + grain * (.2+.42*exposed);
    albedo = mix(albedo,soil*(1.+detail*(1.-.8*snow)),uDetail);
  }
  return mix(vec3(.004,.019,.058), albedo * 1.24, terrain.r);
}
vec3 proceduralColor(vec3 position) {
  vec3 direction = normalize(position);
  float land = atlasLandMask(position);
  float regional = atlasFbm(direction * uRegionalFrequency + uSeed * 0.83);
  float micro = atlasFbm(direction * uMicroFrequency + uSeed * 1.71);
  float latitude = abs(direction.y);
  float polar = uPolarIce < 1.0 ? smoothstep(uPolarIce, 1.0, latitude + regional * 0.08) : 0.;
  float jet = direction.y + .028 * (regional-.5) + .008 * (micro-.5);
  float bands = .5 + .29*sin(jet * 27.0) + .14*sin(jet*64. + regional) + .07*cos(jet*144.);
  vec3 rock = mix(uPaletteA, uPaletteB, smoothstep(0.3, 0.75, regional));
  vec3 fertile = mix(uPaletteB, uPaletteC, smoothstep(0.38, 0.76, micro));
  vec3 terrestrial = mix(rock, fertile, smoothstep(0.34, 0.76, regional));
  vec3 banded = mix(uPaletteA, uPaletteD, bands);
  banded = mix(banded, uPaletteB, atlasFbm(direction * uRegionalFrequency * 0.7));
  vec3 frozen = mix(uPaletteB, uPaletteD, smoothstep(0.28, 0.74, regional));
  vec3 material = mix(terrestrial, banded, step(0.5, uSurfaceMode));
  material = mix(material, frozen, step(1.5, uSurfaceMode));
  material = mix(material, uPaletteD, polar * (0.6 + 0.4 * (1.0 - uSurfaceMode)));
  vec3 oceanFloor = mix(uPaletteA * 0.45, uPaletteB * 0.55, regional);
  if (uSurfaceMode == 1.) {
    vec2 vortex = (direction.xy - vec2(-.26,-.34)) * vec2(5.,10.);
    float eye = length(vortex) + (micro-.5)*.32;
    if (direction.z > 0. && uStorm.r > 0.) {
      material = mix(material, uStorm * (.89 + .14*sin(eye*22.)), 1.-smoothstep(.68,1.,eye));
    }
  }
  vec3 rockColor = mix(oceanFloor, material, .38+.62*land);
  if (uDetail > .001) rockColor *= 1. + (ogeNoise(direction * 1080.)-.5)*.34*uDetail;
  return uSurfaceMode == 1. ? material : rockColor;
}
`;

const NORMAL_PATCH = `
#include <normal_fragment_begin>
float atlasNormalField = ogeNoise(vAtlasPosition * uMicroFrequency + uSeed * 2.31);
vec3 atlasDetailAxis = normalize(vec3(
  sin(vAtlasPosition.y * uMicroFrequency * 0.61 + atlasNormalField * 4.0),
  cos(vAtlasPosition.z * uMicroFrequency * 0.47 - atlasNormalField * 3.0),
  sin(vAtlasPosition.x * uMicroFrequency * 0.53 + atlasNormalField * 5.0)
));
// The procedural field is object-locked; lighting normals are in view space.
atlasDetailAxis = vAtlasNormalMatrix * atlasDetailAxis;
atlasDetailAxis -= normal * dot(normal, atlasDetailAxis);
normal = normalize(normal + atlasDetailAxis * (atlasNormalField - 0.5) * uNormalStrength * (.18 + .82 * uDetail));
`;

function colorUniform(color: string): THREE.IUniform<THREE.Color> {
  return { value: new THREE.Color(color) };
}

function surfaceUniforms(surface: PlanetSurfaceProfile, dynamic: DynamicUniforms, cloudShadowStrength: number): Record<string, THREE.IUniform> {
  return {
    uMapped: dynamic.mapped, uGlobeColor: dynamic.globeColor, uGlobeData: dynamic.globeData,
    uDetail: dynamic.detail, uLocalSun: dynamic.localSun, uCloudOpacity: dynamic.cloudOpacity,
    uSeed: { value: surface.seed },
    uStorm: colorUniform(surface.stormColor ?? "#000000"),
    uCraters: { value: surface.craterStrength ?? 0 },
    uLunar: { value: Boolean(surface.lunar) },
    uRadar: { value: Boolean(surface.survey?.radar) },
    uMDIS: { value: Boolean(surface.survey?.multispectral) },
    uSurveyScale: { value: surface.survey ? 255 * surface.survey.step / surface.survey.radius : 0 },
    uSurfaceMode: { value: surface.mode === "rock" ? 0 : surface.mode === "banded" ? 1 : 2 },
    uMacroFrequency: { value: surface.macroFrequency },
    uRegionalFrequency: { value: surface.regionalFrequency },
    uMicroFrequency: { value: surface.microFrequency },
    uLandBias: { value: surface.landBias },
    uLandDetailWeight: { value: surface.landDetailWeight },
    uPolarIce: { value: surface.polarIce },
    uNormalStrength: { value: surface.normalStrength },
    uCloudShadowStrength: { value: cloudShadowStrength },
    uTime: dynamic.time,
    uPaletteA: colorUniform(surface.palette[0]),
    uPaletteB: colorUniform(surface.palette[1]),
    uPaletteC: colorUniform(surface.palette[2]),
    uPaletteD: colorUniform(surface.palette[3]),
  };
}

function patchPlanetVertex(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = `${SURFACE_VERTEX}\n${shader.vertexShader}`;
  shader.vertexShader = shader.vertexShader.replace(
    "#include <begin_vertex>",
    "#include <begin_vertex>\nvAtlasPosition = transformed;\nvAtlasNormalMatrix = normalMatrix;",
  );
}

function createSurfaceMaterial(surface: PlanetSurfaceProfile, dynamic: DynamicUniforms, cloudShadowStrength: number, cloud?: PlanetCloudProfile, rings = false): THREE.MeshStandardMaterial {
  const uniforms = surfaceUniforms(surface, dynamic, cloudShadowStrength);
  uniforms.uRings = { value: rings };
  uniforms.uWeather = { value: new THREE.Vector4(cloud?.scale, cloud?.coverage, cloud?.radius ?? 1, 0) };
  uniforms.uDrift = { value: new THREE.Vector2(cloud?.speedA, cloud?.speedB) };
  const material = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: surface.roughness, metalness: 0, dithering: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    patchPlanetVertex(shader);
    shader.fragmentShader = `${PROCEDURAL_FRAGMENT}\n${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
      vec3 atlasColor = vec3(0.);
      if (uMapped && uSurveyScale > 0.) {
        vec3 direction = normalize(vAtlasPosition);
        vec2 uv = globeUV(direction);
        vec3 signalRGB = globeSample(uGlobeColor, uv).rgb;
        if (uRadar) {
          // Backscatter is not optical reflectance.
          float echo = sqrt(signalRGB.r);
          vec3 plains = mix(uPaletteB, uPaletteD, smoothstep(.05,.85,echo));
          atlasColor = mix(uPaletteB, plains, smoothstep(.005,.055,echo));
        } else if (uMDIS) {
          // MDIS has small coverage gaps and grazing-angle polar artefacts.
          float coverage = smoothstep(.001,.035,max(signalRGB.r,max(signalRGB.g,signalRGB.b)));
          coverage *= 1. - smoothstep(.955,.997,abs(direction.y));
          atlasColor = mix(vec3(.19,.17,.15),signalRGB,coverage);
        } else {
          atlasColor = signalRGB;
        }
        if (uDetail > .001) {
          float grain = ogeNoise(direction * 1080.) - .5;
          atlasColor *= 1. + uDetail * (.15 * grain + .1 * (atlasFbm(direction * 130.) - .5));
        }
      }
      else if (uMapped && (uLunar || uSurfaceMode == 1.)) atlasColor = globeSample(uGlobeColor,globeUV(normalize(vAtlasPosition))).rgb;
      else if (uMapped) atlasColor = mappedColor(normalize(vAtlasPosition));
      else atlasColor = proceduralColor(vAtlasPosition);
      float atlasCloudShadow = atlasCloudMask(vAtlasPosition) * uCloudShadowStrength;
      diffuseColor.rgb = atlasColor * (1.0 - atlasCloudShadow);
      if (uRings && abs(uLocalSun.y) > .0001) {
        float t = -vAtlasPosition.y / uLocalSun.y;
        if (t > 0.) diffuseColor.rgb *= 1. - .85 * ringDensity(length(vAtlasPosition + uLocalSun*t));
      }
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", NORMAL_PATCH + `
      vec3 local = normalize(vAtlasPosition);
      float bump = 0.;
      vec2 reliefSlope = vec2(0.);
      if (uMapped && uSurfaceMode != 1.) {
        vec2 uv = globeUV(local);
        if (uSurveyScale > 0. && uDetail > .5) {
          // Central differences across texels avoid the blocky derivative of
          // bilinear interpolation when the DEM is magnified.
          vec2 texel = 1. / vec2(textureSize(uGlobeData,0));
          vec2 gradient = vec2(
            textureLod(uGlobeData,uv+vec2(texel.x,0.),0.).g - textureLod(uGlobeData,uv-vec2(texel.x,0.),0.).g,
            textureLod(uGlobeData,uv+vec2(0.,texel.y),0.).g - textureLod(uGlobeData,uv-vec2(0.,texel.y),0.).g
          ) * (.85*uSurveyScale) / texel;
          vec2 sx = dFdx(uv), sy = dFdy(uv);
          sx.x -= round(sx.x); sy.x -= round(sy.x);
          reliefSlope = vec2(dot(gradient,sx),dot(gradient,sy)) * (1. - smoothstep(.993,1.,abs(local.y)));
        } else {
          float h = globeSample(uGlobeData,uv).g;
          bump = h * (uSurveyScale > 0. ? 1.7 * uSurveyScale : (uLunar ? .55 * 20910./1737400. : .002));
        }
      }
      if (!uMapped && uCraters > 0.) bump += uCraters*(impact(local*9.)*.002 + impact(local*32.)*.00035);
      if (uDetail > .001) bump += uDetail * ogeNoise(local * 1750.) * (uSurveyScale > 0. ? .000025 : .000065);
      vec2 slope = vec2(dFdx(bump),dFdy(bump)) + reliefSlope;
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 s = cross(dy,normal), t = cross(normal,dx);
      float det = dot(dx,s);
      float worldRadius = length(dx) / max(length(dFdx(vAtlasPosition)),1e-8);
      normal = normalize(normal - worldRadius * sign(det) * (s*slope.x+t*slope.y) / max(abs(det),1e-14));
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <aomap_fragment>", `
      // Local cavity approximation; attenuate indirect light only.
      float cavity = uCraters > 0. && !uMapped ? max(0.,-impact(local*9.)) : 0.;
      reflectedLight.indirectDiffuse *= 1.-.45*cavity*uDetail;
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <roughnessmap_fragment>", `
      float atlasRoughnessNoise = ogeNoise(vAtlasPosition * uMicroFrequency + uSeed * 0.29);
      float wet = uMapped && !uLunar && uSurfaceMode != 1. && uSurveyScale == 0. ? (1.-smoothstep(.003,.04,globeSample(uGlobeData,globeUV(normalize(vAtlasPosition))).g)) : 0.;
      float roughnessFactor = clamp(roughness + (atlasRoughnessNoise - 0.5) * 0.22 - .12*wet, 0.08, 0.98);
    `);
  };
  material.customProgramCacheKey = () => "atlas-surface-pbr-v5";
  return material;
}

function createOceanMaterial(surface: PlanetSurfaceProfile, ocean: PlanetOceanProfile, dynamic: DynamicUniforms, shadow: number, cloud?: PlanetCloudProfile): THREE.MeshPhysicalMaterial {
  const uniforms = {
    ...surfaceUniforms(surface, dynamic, shadow),
    uWeather: { value: new THREE.Vector4(cloud?.scale, cloud?.coverage, cloud?.radius ?? 1, 0) },
    uDrift: { value: new THREE.Vector2(cloud?.speedA, cloud?.speedB) },
    uOceanDeep: colorUniform(ocean.deepColor),
    uOceanShallow: colorUniform(ocean.shallowColor),
    uOceanRoughness: { value: ocean.roughness },
    uWaveStrength: { value: ocean.waveStrength },
  };
  const material = new THREE.MeshPhysicalMaterial({
    color: "#ffffff",
    roughness: ocean.roughness,
    metalness: 0,
    clearcoat: 0.42,
    clearcoatRoughness: 0.12,
    side: THREE.FrontSide,
    transparent: true,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    patchPlanetVertex(shader);
    shader.fragmentShader = `${PROCEDURAL_FRAGMENT}\n${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
      float atlasLand = atlasLandMask(vAtlasPosition);
      float atlasWater = 1.0 - smoothstep(0.18, 0.78, atlasLand);
      if (atlasWater < 0.015) discard;
      float depth = uMapped ? globeSample(uGlobeData,globeUV(normalize(vAtlasPosition))).b : .5;
      float atlasCoast = uMapped ? .36 * exp(-depth * 13.) + .34 * exp(-depth * 85.) : smoothstep(0.12, 0.8, atlasLand);
      float atlasWave = ogeNoise(normalize(vAtlasPosition) * 47.0 + vec3(uTime * 0.018, 0.0, -uTime * 0.014));
      vec3 waterPos = normalize(vAtlasPosition);
      float capillary = ogeNoise(waterPos * 2100. + vec3(uTime*.27,0.,uTime*.4));
      float ripples = ogeNoise(waterPos * 714. + vec3(.0,uTime*.24,-uTime*.17));
      diffuseColor.rgb = mix(uOceanDeep, uOceanShallow, atlasCoast * 0.67 + atlasWave * 0.06);
      diffuseColor.rgb *= 1. + .29 * uDetail * (capillary + ripples - 1.);
      float foam = smoothstep(.55,.76,atlasWave) * exp(-depth*110.) * uDetail;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.56,.7,.72),foam*.5);
      diffuseColor.a = atlasWater * 0.94;
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>", `${NORMAL_PATCH}
      float atlasWaveNoise = ogeNoise(vAtlasPosition * 175.0 + vec3(uTime * 0.13, 0.0, 0.0));
      normal = normalize(normal + atlasDetailAxis * (atlasWaveNoise - 0.5) * uWaveStrength * (.1 + .9 * uDetail));
      vec3 swell = vec3(.7,.1,.5) * cos(dot(vAtlasPosition,vec3(247.,37.,211.)) - uTime*.64)
        + vec3(-.4,.2,.6) * cos(dot(vAtlasPosition,vec3(-591.,181.,418.)) + uTime*1.13);
      swell += vec3(capillary-.5,ripples-.5,atlasWaveNoise-.5)*1.4;
      vec3 slope = normalize(vAtlasNormalMatrix * swell) * length(swell);
      normal = normalize(normal + (slope - normal*dot(slope,normal)) * .22*uDetail*uWaveStrength);
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
      float grazing = 1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float fresnel = .02 + .98 * pow(grazing,5.);
      float daylight = smoothstep(-.04,.18,dot(normalize(vAtlasPosition),uLocalSun));
      outgoingLight += vec3(.22,.41,.74) * fresnel * daylight;
      outgoingLight *= 1. - atlasCloudMask(vAtlasPosition) * uCloudShadowStrength;
      #include <opaque_fragment>
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <roughnessmap_fragment>", `
      float roughnessFactor = clamp(uOceanRoughness + (atlasWave - 0.5) * 0.09 + .085 * atlasCoast + .05 * uDetail, 0.08, 0.52);
    `);
  };
  material.customProgramCacheKey = () => "atlas-ocean-pbr-v4";
  return material;
}

function createCloudMaterial(profile: PlanetCloudProfile, dynamic: DynamicUniforms, index: number, volume: boolean): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      uTime: dynamic.time,
      uSunDirection: dynamic.sunDirection,
      uColor: colorUniform(profile.color),
      uCoverage: { value: profile.coverage + index * 0.045 },
      uOpacity: { value: profile.opacity * (index === 0 ? 1 : 0.5) },
      uLayerOpacity: { value: 1 },
      uScale: { value: profile.scale * (index === 0 ? 1 : 1.73) },
      uSpeedA: { value: profile.speedA * (index === 0 ? 1 : -0.62) },
      uSpeedB: { value: profile.speedB * (index === 0 ? 1 : -0.71) },
      uPhase: { value: index * 14.19 },
    },
    vertexShader: `
      varying vec3 vCloudNormal;
      varying vec3 vLocalDir;
      varying vec3 vToEye;
      varying vec3 vCloudEye;
      void main() {
        vLocalDir = position;
        vCloudEye = (inverse(modelMatrix) * vec4(cameraPosition,1.)).xyz;
        vToEye = cameraPosition - (modelMatrix * vec4(position,1.)).xyz;
        vCloudNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vCloudNormal;
      uniform float uTime;
      uniform vec3 uSunDirection;
      uniform vec3 uColor;
      uniform float uCoverage;
      uniform float uOpacity;
      uniform float uLayerOpacity;
      uniform float uScale;
      uniform float uSpeedA;
      uniform float uSpeedB;
      uniform float uPhase;
      ${NOISE}
      varying vec3 vLocalDir;
      varying vec3 vToEye;
      varying vec3 vCloudEye;
      void main() {
        if (!gl_FrontFacing && length(vCloudEye) > ${profile.radius.toFixed(5)}) discard;
        vec3 normal = normalize(vCloudNormal);
        vec3 flow = vec3(uTime * uSpeedA + uPhase, uTime * uSpeedB, -uTime * uSpeedA * 0.41);
        vec3 unitPos = normalize(vLocalDir);
        float coverage = weather(unitPos, uScale, flow, uCoverage);
        float detail = 1.-smoothstep(1.05, 2.8, length(vCloudEye));
        vec3 billow = unitPos * 188. + flow.yzx*3.;
        billow += .4 * sin(billow.zxy * 1.4 + flow);
        float erosionFine = 1.44 * ogeNoise(billow) + .56 * ogeNoise(billow*3.5 - flow.zxy*8.);
        coverage = clamp(coverage * (1. + detail * (erosionFine-1.)*.45),0.,1.);
        coverage *= 1.-detail*.28;
        if (coverage < .005) discard;
        ${volume ? `
          // Integrate a thin weather slab. Restrict grazing paths at the limb.
          vec3 ray = normalize(vLocalDir - vCloudEye);
          float path = .004 / max(.18, abs(dot(ray, normalize(vLocalDir))));
          float optical = 0.;
          for (int i=0; i<5; i++) {
            float t = (float(i)+.5)/5.;
            vec3 samplePos = vLocalDir + ray * path * (gl_FrontFacing ? t : -t);
            float erosion = ogeNoise(samplePos * 223. + flow.yzx * 6.)
              + .4 * ogeNoise(samplePos * 615. - flow.zxy * 10.);
            optical += max(0.,coverage + (erosion-.7)*.73 - pow(abs(t-.5),2.)*1.6);
          }
          coverage = 1. - exp(-optical * .5 * min(2.,path/.004));
        ` : ""}
        float mu = dot(normal,uSunDirection);
        float rim = pow(max(dot(-normalize(vToEye),uSunDirection),0.),8.);
        float light = smoothstep(-.09,.25,mu) * (.28 + max(mu,0.) * 1.45 + rim * .55);
        light *= (1.-.17*coverage*(1.-max(mu,0.))) * (1.+.16*detail*(erosionFine-1.));
        gl_FragColor = vec4(uColor * light, coverage * uOpacity * uLayerOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  material.customProgramCacheKey = () => `atlas-clouds-v4-${index}-${volume}-${profile.radius}`;
  return material;
}

function createAtmosphereMaterial(profile: PlanetAtmosphereProfile, quality: AtlasQualityProfile, dynamic: DynamicUniforms): THREE.ShaderMaterial {
  const transmission = transmissionTable(profile);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // Integrate only up to the planet intersection. A back-face depth test
    // would otherwise hide all front-side haze behind the opaque globe.
    depthTest: false,
    side: THREE.BackSide,
    blending: THREE.NormalBlending,
    uniforms: {
      uSunDirection: dynamic.sunDirection,
      uLayerOpacity: { value: 1 },
      uTransmission: { value: transmission },
      uPlanetRadius: { value: profile.planetRadius },
      uAtmosphereRadius: { value: profile.atmosphereRadius },
      uRayleigh: { value: new THREE.Vector3(...profile.rayleighScattering) },
      uRayleighScaleHeight: { value: profile.rayleighScaleHeight },
      uMieScattering: { value: profile.mieScattering },
      uMieAbsorption: { value: profile.mieAbsorption },
      uMieScaleHeight: { value: profile.mieScaleHeight },
      uMieAnisotropy: { value: profile.mieAnisotropy },
      uAbsorption: { value: new THREE.Vector3(...(profile.absorption ?? [0, 0, 0])) },
      uSunIntensity: { value: profile.sunIntensity },
      uExposure: { value: profile.exposure },
    },
    vertexShader: `
      varying vec3 vAtmospherePosition;
      varying vec3 vAtmosphereCamera;
      varying vec3 vAtmosphereSun;
      uniform vec3 uSunDirection;
      void main() {
        // Object space also handles axial tilt and the comparison viewport.
        mat4 worldToPlanet = inverse(modelMatrix);
        vAtmospherePosition = position;
        vAtmosphereCamera = (worldToPlanet * vec4(cameraPosition, 1.0)).xyz;
        vAtmosphereSun = normalize(mat3(worldToPlanet) * uSunDirection);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vAtmospherePosition;
      varying vec3 vAtmosphereCamera;
      varying vec3 vAtmosphereSun;
      uniform float uLayerOpacity;
      uniform sampler2D uTransmission;
      uniform float uPlanetRadius;
      uniform float uAtmosphereRadius;
      uniform vec3 uRayleigh;
      uniform float uRayleighScaleHeight;
      uniform float uMieScattering;
      uniform float uMieAbsorption;
      uniform float uMieScaleHeight;
      uniform float uMieAnisotropy;
      uniform vec3 uAbsorption;
      uniform float uSunIntensity;
      uniform float uExposure;
      vec2 sphereInterval(vec3 origin, vec3 direction, float radius) {
        float b = dot(origin, direction);
        float d = b * b - dot(origin, origin) + radius * radius;
        if (d < 0.0) return vec2(1.0, -1.0);
        float root = sqrt(d);
        return vec2(-b - root, -b + root);
      }
      vec2 density(vec3 point) {
        float altitude = max(length(point) - uPlanetRadius, 0.0)
          / max(uAtmosphereRadius - uPlanetRadius, 0.001);
        return exp(-altitude / max(vec2(uRayleighScaleHeight, uMieScaleHeight), vec2(0.001)));
      }
      vec3 extinction(vec2 column) {
        return uRayleigh * column.x
          + vec3(uMieScattering + uMieAbsorption) * column.y
          + uAbsorption * column.x;
      }
      void main() {
        vec3 origin = vAtmosphereCamera;
        vec3 direction = normalize(vAtmospherePosition - origin);
        vec3 sunDirection = normalize(vAtmosphereSun);
        vec2 interval = sphereInterval(origin, direction, uAtmosphereRadius);
        float start = max(interval.x, 0.0);
        float finish = interval.y;
        vec2 ground = sphereInterval(origin, direction, uPlanetRadius);
        if (ground.x > 0.0 && ground.y >= ground.x) finish = min(finish, ground.x);
        if (finish <= start) discard;
        const int VIEW_STEPS = ${quality.scatteringSteps};
        float stepLength = (finish - start) / float(VIEW_STEPS);
        float thickness = max(uAtmosphereRadius - uPlanetRadius, 0.001);
        vec2 viewColumn = vec2(0.0);
        vec3 radiance = vec3(0.0);
        float mu = dot(direction, sunDirection);
        float rayleighPhase = 0.0596831 * (1.0 + mu * mu);
        float g = clamp(uMieAnisotropy, 0.0, 0.95);
        float miePhase = (1.0 - g * g) / (12.566371 * pow(max(1.0 + g * g - 2.0 * g * mu, 0.01), 1.5));
        for (int sampleIndex = 0; sampleIndex < VIEW_STEPS; sampleIndex++) {
          vec3 point = origin + direction * (start + (float(sampleIndex) + 0.5) * stepLength);
          vec2 sampleColumn = density(point) * stepLength / thickness;
          float h = clamp((length(point) - uPlanetRadius) / thickness, 0., 1.);
          float solar = dot(normalize(point),sunDirection);
          vec2 uv = vec2(.5+.5*solar, sqrt(h));
          vec2 dims = vec2(textureSize(uTransmission, 0));
          vec3 direct = texture(uTransmission, (uv * (dims-1.) + .5) / dims).rgb;
          vec3 attenuation = exp(-extinction(viewColumn + sampleColumn * .5));
          vec3 skyBounce = uRayleigh * .035 * smoothstep(-.18, .12, solar) * (1.-h);
          radiance += attenuation * (direct * direct + skyBounce) * (uRayleigh * sampleColumn.x * rayleighPhase
            + vec3(uMieScattering * sampleColumn.y * miePhase));
          viewColumn += sampleColumn;
        }
        float alpha = clamp(1.0 - dot(exp(-extinction(viewColumn)), vec3(0.333333)), 0.0, 0.9);
        // Straight alpha: do not multiply scattering by optical depth twice.
        gl_FragColor = vec4(radiance * uSunIntensity * uExposure * 4.0 / max(alpha, 0.0001), alpha * uLayerOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  material.addEventListener("dispose", () => transmission.dispose());
  material.customProgramCacheKey = () => `atlas-atmosphere-path-v4-${quality.scatteringSteps}`;
  return material;
}

export function createAtlasPlanetMaterials(profile: PlanetVisualProfile, quality: AtlasQualityProfile): AtlasPlanetMaterials {
  const dynamic: DynamicUniforms = {
    time: { value: 0 },
    sunDirection: { value: new THREE.Vector3(0, 1, 1).normalize() },
    localSun: { value: new THREE.Vector3() },
    cloudOpacity: { value: 1 },
    mapped: { value: false },
    globeColor: { value: null },
    globeData: { value: null },
    detail: { value: 0 },
  };
  const cloudShadowStrength = quality.cloudShadows ? profile.clouds?.shadowStrength ?? 0 : 0;
  const atmosphere = profile.atmosphere ? createAtmosphereMaterial(profile.atmosphere, quality, dynamic) : undefined;
  const clouds = profile.clouds && quality.cloudLayers > 0
    ? Array.from({ length: quality.cloudLayers }, (_, index) => createCloudMaterial(profile.clouds!, dynamic, index, quality.cloudShadows && (index === 0 || quality.scatteringSteps > 12)))
    : [];
  return {
    rings: profile.rings ? saturnRings(dynamic.localSun.value) : undefined,
    surface: createSurfaceMaterial(profile.surface, dynamic, cloudShadowStrength, profile.clouds, profile.rings),
    ocean: profile.ocean ? createOceanMaterial(profile.surface, profile.ocean, dynamic, cloudShadowStrength, profile.clouds) : undefined,
    clouds,
    atmosphere,
    setMaps(maps) {
      dynamic.globeColor.value = maps.color;
      dynamic.globeData.value = maps.relief ?? null;
      dynamic.mapped.value = true;
    },
    setCloudOpacity(value) { dynamic.cloudOpacity.value = value; },
    update(elapsedSeconds, cameraPosition, sunDirection) {
      dynamic.time.value = elapsedSeconds;
      dynamic.sunDirection.value.copy(sunDirection);
      dynamic.localSun.value.copy(sunDirection);
      if (profile.axialPitch) dynamic.localSun.value.applyAxisAngle(AXIS_X, -profile.axialPitch);
      if (profile.axialTilt) dynamic.localSun.value.applyAxisAngle(AXIS_Z, -profile.axialTilt);
      dynamic.detail.value = 1 - THREE.MathUtils.smoothstep(cameraPosition.length(), 1.08, 2.85);
      if (profile.surface.survey?.radar && atmosphere) {
        // Cut away the opaque sky progressively to inspect the Magellan map.
        const sky = THREE.MathUtils.smoothstep(cameraPosition.length(), 1.28, 2.65);
        atmosphere.uniforms.uLayerOpacity.value = .08 + .92 * sky;
        for (const cloud of clouds) cloud.uniforms.uLayerOpacity.value = sky;
      }
    },
  };
}

const AXIS_Z = new THREE.Vector3(0, 0, 1);
const AXIS_X = new THREE.Vector3(1, 0, 0);
