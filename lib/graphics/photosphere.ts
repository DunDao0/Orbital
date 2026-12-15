import { Mesh, ShaderMaterial, SphereGeometry } from "three";

// Illustrative features only: this is not a dated measurement of solar activity.
export function photosphere() {
  const time = { value: 0 };
  const material = new ShaderMaterial({
    uniforms: { time },
    vertexShader: `
      varying vec3 pos;
      varying vec3 eye;
      void main() {
        pos = position;
        eye = (inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 pos;
      varying vec3 eye;
      uniform float time;
      float field(vec3 p) {
        return .5+.1666*(sin(p.x+sin(p.y))+sin(p.y+sin(p.z))+sin(p.z+sin(p.x)));
      }
      void main() {
        vec3 ray = normalize(eye-pos);
        vec3 offset = pos-ray*dot(pos,ray);
        float radius = length(offset);
        vec3 p = offset/max(.00001,radius);
        float flare = field(p * 27. + time*.09) * field(p*54. - time*.1);
        float halo = exp(-max(0.,radius-1.) * (14.-9.*flare));
        float mu = sqrt(max(0.,1.-radius*radius));
        vec3 hit = p * min(1.,radius) + ray * mu;
        vec3 drift = hit*24. + time*.035;
        float patches = field(drift + 1.8*sin(drift.yzx));
        float grain = field(hit * 275. + 2.*sin(97.*hit.yzx + time*.09));
        float spots = smoothstep(.03,.18,patches + .08*grain);
        vec3 fire = mix(vec3(1.9,.24,.009),vec3(4.1,1.5,.135),grain*.52+patches*.48);
        vec3 color = radius<1. ? fire * (.45+.55*mu)*(.26+.74*spots)
          : vec3(.77,.21,.025) * halo * (.4+flare);
        gl_FragColor = vec4(color, radius<1. ? 1. : halo*(1.-smoothstep(1.16,1.34,radius)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false,
  });
  return new Mesh(new SphereGeometry(1.35,72,48), material);
}
