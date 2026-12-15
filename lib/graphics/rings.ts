import * as THREE from "three";

// Visual radial profile, not a measurement of optical depth. Both receivers
// sample the same profile (including the division) in planet-local space.
export const RING_FIELD = `
  float ringDensity(float r) {
    float grain = .72 + .08*sin(160.0*r) + .04*sin(490.0*r);
    float inner = smoothstep(1.26,1.52,r);
    float gap = 1.0 - .96*(smoothstep(1.877,1.897,r)-smoothstep(1.938,1.95,r));
    return grain * (.3 + .7*inner) * gap * smoothstep(1.26,1.30,r) * (1.-smoothstep(2.06,2.10,r));
  }
`;

export function saturnRings(sun: THREE.Vector3) {
  const material = new THREE.ShaderMaterial({
    uniforms: { sunlight: { value: sun } },
    side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 ringPoint;
      void main() {
        ringPoint=vec3(position.x,0.,position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform vec3 sunlight;
      varying vec3 ringPoint;
      ${RING_FIELD}
      void main() {
        float r=length(ringPoint);
        float t=max(0.,-dot(ringPoint,sunlight));
        float shadow=smoothstep(.97,1.02,length(ringPoint+t*sunlight));
        float optical=ringDensity(r);
        vec3 color=mix(vec3(.34,.24,.16),vec3(.94,.83,.64),optical);
        gl_FragColor=vec4(color*(.09+shadow*(.36+abs(sunlight.y))),optical);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.26, 2.1, 192), material);
  ring.rotation.x = Math.PI / 2;
  ring.renderOrder = 4;
  return ring;
}
