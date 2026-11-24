import * as THREE from 'three';
import spec from 'scene-spec';
import {createBody} from './body.mjs';
import {createConsole, VIEWPORT} from './studio/console.js';
import {makeCursor, makeLabels, PAPER_GREEN, SHIFT} from './studio/look.js';
import {createStage, PAPER} from './studio/stage.js';
import {createViewControls} from './view-controls.mjs';

const cuts = CUTS;
const app = document.getElementById('app');
const canvas = document.createElement('canvas');
const query = new URLSearchParams(location.search);
const capture = query.has('render') || query.has('capture') || window.__CAPTURE;
const viewer = query.has('viewer') && !capture;
const quick = query.has('preview-quality');
const silhouette = createBody(spec);
const center = silhouette.bounds.getCenter(new THREE.Vector3());
const size = silhouette.bounds.getBoundingSphere(new THREE.Sphere()).radius;
const controls = spec.groups.slice(1).map((group, index) => [String(index + 1), group]);
const escape = text => String(text).replace(/[&<>"']/g, character =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[character]);
const [name, ...code] = spec.title.trim().split(/\s+/);
const firstName = escape(name);
canvas.id = 'gl';
app.append(canvas);
document.title = spec.title + ' · Cutaway';
Object.assign(PAPER, PAPER_GREEN);

const stage = createStage({canvas, floorY: silhouette.bounds.min.y - 0.26, span: Math.max(3.8, size * 1.15)});
if (quick) {
  stage.setQuality({samples: 2, ao: false, floor: 'quarter', self: false, shadow: 512});
} else if (!capture) {
  stage.setQuality({samples: 4, ao: true, floor: 'half', shadow: 2048, blur: 8});
}
stage.addBody(silhouette);

const pills = controls.map(([key, {name}]) => [key, escape(name)]);
pills.push(['exploded', 'Teardown']);
const sub = Object.fromEntries(controls.map(([key, {detail}]) => [key, [escape(detail)]]));
sub.overview = [spec.groups.length - 1 + ' removable assemblies'];
sub.exploded = ['Full assembly separation', 'Orbit and reassembly'];
const ui = createConsole(app, {
  name: firstName, code: escape(code.join(' ')), title: escape(spec.title + ' · Exploded View'), date: '',
  nav: [['overview', 'Overview'], ...pills], pills, sub,
  cards: [
    {k: 'Motion', kind: 'wave', unit: 'Hz'}, {k: 'Separation', kind: 'bar', unit: '%'},
    {k: 'Assembly travel', kind: 'bars', n: 5}, {k: 'Locked assemblies', kind: 'bar', unit: '%'},
  ],
});
if (viewer) {
  const layout = document.createElement('style');
  layout.textContent = '#app{width:100%!important;height:100%!important;inset:0!important;transform:none!important}.vp{display:none!important}#gl{outline-offset:-4px}';
  document.head.appendChild(layout);
}
const anchors = Object.fromEntries(silhouette.groups.map(({pivot}, index) =>
  [String(index), {obj: pivot, at: new THREE.Vector3()}]));
const readLabels = makeLabels(stage, anchors);
const cursors = Object.fromEntries(Object.entries(cuts).map(([mode, cut]) => [mode, makeCursor(ui, [
  ...cut.reveals.map(([t, index]) => ({t, act: String(index)})),
  {t: cut.explode, act: 'exploded'},
])]));
let ar = 1600 / 900;
const lens = Math.tan(THREE.MathUtils.degToRad(15));
const origin = new THREE.Vector3();
const worldUp = new THREE.Vector3(0, 1, 0);
const eye = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const point = new THREE.Vector3();
const target = new THREE.Vector3();
const fitBounds = new THREE.Box3();
const azimuth = Math.atan2(spec.camera[0], spec.camera[2]);
const elevation = Math.atan2(spec.camera[1], Math.hypot(spec.camera[0], spec.camera[2]));
const angleOffsets = [-.78, .97, -.62, 1.35, .52];
const heightOffsets = [.22, -.08, .27, -.2, -.24];
const lower = viewer ? .79 : 2 * (VIEWPORT.y1 - 536) / 900;
const side = viewer ? .83 : 2 * (VIEWPORT.x1 - 785) / 1600;
let viewControls;
const smooth = value => {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * t * (t * (6 * t - 15) + 10);
};

function fit(box, vertical, horizontal) {
  let distance = 0;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        point.set(x, y, z).sub(target).applyMatrix4(matrix);
        distance = Math.max(distance, point.z
          + Math.max(Math.abs(point.x) / (ar * horizontal), Math.abs(point.y) / vertical) / lens);
      }
    }
  }
  return distance;
}

function render(time, mode = 'full', picked = 0) {
  const isStill = mode === 'still';
  const manual = mode === 'manual';
  const cut = cuts[mode] ?? cuts.full;
  const t = Math.max(0, time);
  let active = manual ? (picked < 6 ? picked : 0) : 0;
  let open = active ? smooth(t / .85) : 0;
  if (!manual && !isStill) {
    for (const [beat, part] of cut.reveals) {
      if (t >= beat && t < beat + cut.hold) {
        active = part;
        open = smooth((t - beat) / .86) * (1 - smooth((t - beat - cut.hold + .50) / .50));
      }
    }
  }
  const spread = manual ? (picked === 6 ? smooth(t / 1.05) : 0)
    : isStill ? 0 : smooth((t - cut.explode) / 1.06) * (1 - smooth((t - cut.assemble) / .82));
  const spin = manual ? spread * .46 : isStill ? 0
    : smooth((t - cut.explode) / (cut.assemble + .82 - cut.explode)) * 5.76;
  const entering = manual || isStill ? 0 : 1 - smooth(t / 1.07);
  const leaving = manual || isStill ? 0 : smooth((t - cut.exit) / (cut.duration - cut.exit));
  const {root, groups, bounds} = silhouette;
  root.position.set(-size * .55 * entering + size * 1.10 * leaving,
    isStill ? 0 : Math.sin(t * 5.4) * size * .022 + size * (.39 * leaving - .12 * entering),
    -size * .6 * entering);
  root.rotation.set(0, isStill ? 0 : Math.sin(t * .81) * .11, entering * -.08 + leaving * .07);
  const travel = [];
  groups.forEach((section, index) => {
    const part = active === index ? open : 0;
    const amount = index ? size * (.47 * part + spread * (index === 5 ? .23 : .49 + index * .027)) : 0;
    section.pivot.position.copy(section.center).addScaledVector(section.direction, amount);
    section.pivot.rotation.set(...section.turn.map(a => a * (part + spread * .69)));
    for (const {mesh, home, radial, amplitude, disperse, rest} of section.details) {
      mesh.position.copy(home).addScaledVector(radial, disperse * spread * size * .48);
      mesh.rotation.copy(rest);
      mesh.rotation.y += spread * radial.x * disperse;
      mesh.rotation.x += spread * radial.z * disperse;
      if (!isStill && amplitude) {
        mesh.position.x += Math.sin(t * 5.4 + home.y * 2.1 + home.x * .5) * amplitude * (1 - spread * .85);
        mesh.position.z += Math.cos(t * 5.4 + home.y * 1.7) * amplitude * .53 * (1 - spread * .85);
      }
    }
    if (index) travel.push(Math.max(part, spread));
  });
  root.updateMatrixWorld(true);
  target.copy(center);
  const input = !capture && !isStill ? viewControls?.state : null;
  const az = azimuth + spin + (active ? angleOffsets[active - 1] * open : 0) + (input ? input.yaw + input.parallaxX : 0);
  const el = THREE.MathUtils.clamp(elevation + (active ? heightOffsets[active - 1] * open : 0) + .18 * spread
    + (input ? input.pitch + input.parallaxY : 0), -1.25, 1.25);
  eye.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  matrix.lookAt(eye, origin, worldUp).invert();
  const overviewDistance = fit(bounds, isStill ? .92 : lower * .99, isStill ? .91 : side * .94);
  let distance = overviewDistance;
  if (spread > .005) {
    fitBounds.setFromObject(root);
    target.lerp(fitBounds.getCenter(point), .88 * spread);
    for (const {pivot} of groups) {
      fitBounds.setFromObject(pivot);
      distance = Math.max(distance, fit(fitBounds, lower * 1.02, side * 1.02));
    }
  } else if (active) {
    const section = groups[active];
    target.lerp(section.pivot.getWorldPosition(point), open * .76);
    fitBounds.setFromObject(section.pivot);
    distance = THREE.MathUtils.lerp(overviewDistance,
      Math.max(overviewDistance * .59, fit(fitBounds, lower * .91, side * .9)), open);
  }
  if (input) distance *= input.zoom;
  const [sx, sy] = isStill || viewer ? [0, 0] : [SHIFT[0], SHIFT[1] - open * 56];
  stage.frame({tx: target.x, ty: target.y, tz: target.z, d: distance, az, el, sx, sy},
    {guides: isStill ? 0 : .25 + spread * .62});
  ui.root.hidden = isStill || viewer;
  if (isStill) return;
  const activeData = active && spec.groups[active];
  const counted = Math.max(open, spread);
  const released = t >= cut.assemble && t <= cut.assemble + .83;
  const callouts = activeData ? readLabels({o: open, set: [
    [String(active), escape(activeData.name), escape(activeData.detail)],
    ...(active === 3 ? [['0', 'Chassis', 'Exposed mechanism']] : []),
  ]}) : spread > .2 ? readLabels({o: spread, set: controls
      .filter(([key]) => key === '3' || key === '4' || key === '5')
      .map(([key, group]) => [key, escape(group.name), escape(group.detail)])}) : [];
  ui.update({
    time: manual ? 0 : t, dur: cut.duration, view: active ? String(active) : spread > .15 ? 'exploded' : 'overview',
    status: activeData ? activeData.name + ' release' : released && !manual ? 'Reassembly'
      : spread > .15 ? 'Teardown' : entering > .2 ? 'Approach' : leaving > .17 ? 'Release' : 'Hovering',
    apart: Math.round(counted * 100), callouts, cursor: cursors[mode]?.(t),
    cards: [
      {v: '0.9', wave: Array.from({length: 25}, (_, i) => Math.sin(i * .44 + t * 5.4) * (.62 - .43 * spread))},
      {v: Math.round(counted * 100), bar: counted}, {bars: travel.map(value => value * .8 + .19)},
      {v: travel.filter(value => value < .14).length * 20, bar: travel.filter(value => value < .14).length / 5},
    ],
  });
}

const setLayout = () => {
  if (viewer) {
    ar = innerWidth / Math.max(1, innerHeight);
    stage.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5));
    return;
  }
  const scale = Math.min(innerWidth / 1600, innerHeight / 900);
  app.style.transform = `translate(${Math.round((innerWidth - 1600 * scale) / 2)}px, ${Math.round((innerHeight - 900 * scale) / 2)}px) scale(${scale})`;
  const ratio = Math.max(0.18, scale) * Math.min(devicePixelRatio || 1, 1.5);
  stage.resize(1600, 900, ratio);
};
setLayout();
addEventListener('resize', () => {setLayout(); if (capture) render(0, 'still');});
window.cutaway = {render, capture: Boolean(capture), groups: spec.groups.map(({name, detail}, index) => ({index, name, detail})), title: spec.title,
  getCameraState: () => ({position: stage.camera.position.toArray(), projection: stage.camera.projectionMatrix.toArray(), view: stage.camera.matrixWorldInverse.toArray()}),
};
window.DURATION = cuts.short.duration;
window.seek = time => render(time, query.get('cut') === 'full' ? 'full' : 'short');

if (capture) {
  render(0, 'still');
} else {
  let start = performance.now();
  let picked = 0;
  let manual = viewer;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) manual = true;
  const publishSelection = () => dispatchEvent(new CustomEvent('cutaway:selection', {detail: {
    part: manual ? picked : null, playing: !manual,
    name: !manual ? 'Auto play' : picked === 6 ? 'Teardown' : picked ? spec.groups[picked].name : 'Overview',
  }}));
  const inspect = (part, toggle = true) => {
    if (!Number.isInteger(part) || part < 0 || part > 6) return;
    const backToOverview = toggle && manual && picked === part;
    manual = true;
    picked = backToOverview ? 0 : part;
    start = performance.now();
    publishSelection();
  };
  const pauseForInput = () => {
    if (manual) return;
    manual = true; picked = 0; start = performance.now(); publishSelection();
  };
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pickPart = (x, y) => {
    const bounds = canvas.getBoundingClientRect();
    pointer.set((x - bounds.left) / bounds.width * 2 - 1, -(y - bounds.top) / bounds.height * 2 + 1);
    raycaster.setFromCamera(pointer, stage.camera);
    for (const hit of raycaster.intersectObject(silhouette.root, true)) {
      let object = hit.object;
      while (object && !Number.isInteger(object.userData.cutawayGroup)) object = object.parent;
      if (object) {inspect(object.userData.cutawayGroup); return;}
    }
  };
  viewControls = createViewControls(canvas, {onPick: pickPart, onInteract: pauseForInput, reducedMotion});
  Object.assign(window.cutaway, {
    inspect: part => inspect(part),
    play() {manual = false; picked = 0; start = performance.now(); publishSelection();},
    resetView() {viewControls.reset(); manual = true; picked = 0; start = performance.now(); publishSelection();},
    getState() {return {...viewControls.state, part: picked, playing: !manual, viewer,
      cameraPosition: stage.camera.position.toArray()};},
    // Normalised hit locations let browser checks verify real mesh picking without guessing coordinates.
    getPickTargets() {
      return silhouette.groups.map(({pivot}, index) => {
        const p = new THREE.Box3().setFromObject(pivot).getCenter(new THREE.Vector3());
        const projected = stage.project(p);
        return {index, point: projected && [projected[0] / stage.size.w, projected[1] / stage.size.h]};
      });
    },
  });
  for (const [key, button] of Object.entries(ui.pills)) {
    button.setAttribute('tabindex', '0');
    button.setAttribute('role', 'button');
    const select = () => {
      const part = key === 'exploded' ? 6 : Number(key);
      inspect(part);
    };
    button.addEventListener('click', select);
    button.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); select();}
    });
  }
  addEventListener('keydown', event => {
    if (event.key === 'Escape') window.cutaway.resetView();
  });
  const loop = now => {
    const time = (now - start) / 1000;
    viewControls.tick(now);
    render(reducedMotion && manual ? 2 : manual ? time : time % cuts.short.duration, manual ? 'manual' : 'short', picked);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
