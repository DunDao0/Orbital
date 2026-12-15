import { DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from "three";
import type { PlanetAtmosphereProfile } from "../../app/components/atlas/planetVisualProfiles";

/** Optical transmission towards the Sun. X = local solar cosine, Y = sqrt(altitude).
 * Store sqrt(T) in linear RGBA8 to retain low values near sunset on WebGL2.
 */
export function transmissionTable(p: PlanetAtmosphereProfile) {
  const width = 192, height = 48, steps = 24;
  const bytes = new Uint8Array(width * height * 4);
  const outer = p.atmosphereRadius, inner = p.planetRadius;
  const shell = outer - inner;
  for (let j = 0; j < height; j++) {
    const radius = inner + shell * (j / (height-1)) ** 2;
    for (let i = 0; i < width; i++) {
      const mu = i * 2 / (width-1) - 1;
      const b = radius * mu;
      if (b < 0 && b*b >= radius*radius - inner*inner) continue;
      const length = Math.sqrt(b*b + outer*outer - radius*radius) - b;
      let air = 0, haze = 0;
      for (let k = 0; k < steps; k++) {
        const s = length * (k + .5) / steps;
        const h = (Math.sqrt(radius*radius + 2*b*s + s*s) - inner) / shell;
        air += Math.exp(-h / p.rayleighScaleHeight);
        haze += Math.exp(-h / p.mieScaleHeight);
      }
      const offset = (j*width+i)*4;
      for (let c = 0; c < 3; c++) {
        const extinction = air*(p.rayleighScattering[c] + (p.absorption?.[c] ?? 0))
          + haze*(p.mieScattering + p.mieAbsorption);
        bytes[offset+c] = Math.round(255 * Math.exp(-.5 * extinction * length / (steps*shell)));
      }
      bytes[offset+3] = 255;
    }
  }
  const table = new DataTexture(bytes, width, height, RGBAFormat, UnsignedByteType);
  table.minFilter = table.magFilter = LinearFilter;
  table.needsUpdate = true;
  return table;
}
