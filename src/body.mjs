import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const physical = options => new THREE.MeshPhysicalMaterial(options);
const materialSet = accent => ({
  shell: physical({ color: 0xf5f4eb, roughness: 0.26, metalness: 0.12, clearcoat: 0.52 }),
  dark: physical({ color: 0x11191e, roughness: 0.46, metalness: 0.54, envMapIntensity: 0.77 }),
  metal: physical({ color: 0x9eabad, roughness: 0.32, metalness: 0.86 }),
  copper: physical({ color: 0xba6437, roughness: 0.27, metalness: 0.82 }),
  glass: physical({ color: 0x39494b, metalness: 0.45, roughness: 0.14, transparent: true, opacity: 0.49, depthWrite: false, clearcoat: 0.9 }),
  domeGlass: physical({
    color: 0x12242a, roughness: 0.18, metalness: 0.20, envMapIntensity: 0.72, transparent: true,
    opacity: 0.77, depthWrite: false, clearcoat: 0.84, clearcoatRoughness: 0.08,
  }),
  accent: physical({ color: accent, roughness: 0.31, metalness: 0.23, clearcoat: 0.4 }),
  emissive: physical({ color: accent, emissive: accent, emissiveIntensity: 0.88, roughness: 0.26 }),
  rubber: physical({ color: 0x141718, roughness: 0.84, metalness: 0 }),
});
function gearGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 64; i++) {
    const angle = i / 64 * Math.PI * 2;
    const radius = i % 4 === 0 || i % 4 === 3 ? 0.41 : 0.5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.17, 0, 2 * Math.PI, true);
  shape.holes.push(hole);
  const gear = new THREE.ExtrudeGeometry(shape, { depth: 0.94, bevelEnabled: true, bevelSegments: 1, bevelThickness: 0.03, bevelSize: 0.013 });
  return gear.center();
}
function ceramicRib() {
  const path = new THREE.Curve();
  path.getPoint = (t, point = new THREE.Vector3()) => {
    const angle = 0.13 + 1.44 * t;
    return point.set(0.502 * Math.sin(angle), 0.502 * Math.cos(angle), 0);
  };
  return new THREE.TubeGeometry(path, 32, 0.024, 10, false);
}
const geometries = {
  dome: new THREE.SphereGeometry(0.5, 72, 28, 0, 2 * Math.PI, 0, Math.PI / 2),
  rib: ceramicRib(),
  box: new RoundedBoxGeometry(1, 1, 1, 3, 0.08),
  ellipsoid: new THREE.SphereGeometry(0.5, 32, 20),
  cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 36),
  cone: new THREE.ConeGeometry(0.5, 1, 36),
  rim: new THREE.TorusGeometry(0.48, 0.02, 12, 72),
  torus: new THREE.TorusGeometry(0.39, 0.11, 12, 48),
  gear: gearGeometry(),
  capsule: new THREE.CapsuleGeometry(0.34, 0.32, 8, 20).scale(1 / 0.68, 1, 1 / 0.68),
};


export function createBody(spec) {
  const root = new THREE.Group();
  const clear = [];
  const groups = [];
  const materials = materialSet(spec.accent);
  const toVector = values => new THREE.Vector3(...values);
  for (const assembly of spec.groups) {
    const pivot = new THREE.Group();
    pivot.userData.cutawayGroup = groups.length;
    root.add(pivot);
    const segments = assembly.parts.map(part => {
      const material = materials[part.finish];
      const mesh = new THREE.Mesh(geometries[part.shape], material);
      mesh.position.set(...part.at);
      mesh.scale.set(...part.size);
      mesh.rotation.set(...part.rotate.map(THREE.MathUtils.degToRad));
      if (material.transparent) clear.push(mesh);
      else mesh.castShadow = mesh.receiveShadow = true;
      pivot.add(mesh);
      return mesh;
    });
    const center = new THREE.Box3().setFromObject(pivot).getCenter(new THREE.Vector3());
    for (const mesh of segments) mesh.position.sub(center);
    pivot.position.copy(center);
    const direction = toVector(assembly.direction).normalize();
    const turn = assembly.angle.map(THREE.MathUtils.degToRad);
    const isLimb = /tentacle/i.test(assembly.name);
    const details = segments.map((mesh, index) => {
      const home = mesh.position.clone();
      const radial = home.clone().add(new THREE.Vector3(
        Math.sin(index * 7.31) * .54, Math.cos(index * 2.53) * .48, Math.sin(index * 4.17) * .54,
      )).normalize();
      const amplitude = isLimb ? THREE.MathUtils.clamp((-home.y - center.y - .45) * .045, 0, .115) : 0;
      const disperse = .24 + .52 * (Math.sin(index * 5.73 + .42) * .5 + .5);
      const largestPart = mesh.geometry === geometries.dome || mesh.geometry === geometries.rib
        || mesh.geometry === geometries.rim || Math.max(...mesh.scale.toArray()) > 1.3;
      if (largestPart) radial.multiplyScalar(index ? .2 : .04);
      return {mesh, home, radial, amplitude, disperse, rest: mesh.rotation.clone()};
    });
    groups.push({center, pivot, direction, turn, details});
  }
  const bounds = new THREE.Box3().setFromObject(root, true);
  return {root, clear, M: {}, groups, bounds};
}
