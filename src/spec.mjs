import { readFileSync } from 'node:fs';

const shape = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const string = { type: 'string' };
const number = { type: 'number' };
const vector = { type: 'array', items: number };
const list = (items) => ({ type: 'array', items });

export const geometry = ['box', 'ellipsoid', 'cylinder', 'cone', 'torus', 'gear', 'capsule', 'dome', 'rib', 'rim'];
export const finishes = ['shell', 'dark', 'metal', 'copper', 'glass', 'domeGlass', 'accent', 'emissive', 'rubber'];
export const schema = shape({
  title: string,
  accent: string,
  camera: vector,
  referenceBox: vector,
  checklist: list(string),
  previousDraftGrades: list(shape({
    verdict: { type: 'string', enum: ['yes', 'partial', 'no'] },
    note: string,
  })),
  groups: list(shape({
    name: string,
    detail: string,
    direction: vector,
    angle: vector,
    parts: list(shape({
      shape: { type: 'string', enum: geometry },
      finish: { type: 'string', enum: finishes },
      at: vector,
      size: vector,
      rotate: vector,
    })),
  })),
});

function requireSpec(condition, message) {
  if (!condition) throw new Error('Invalid model: ' + message);
}

function numeric(values, length, min, max) {
  return Array.isArray(values) && values.length === length
    && values.every(value => Number.isFinite(value) && value >= min && value <= max);
}

// Codex sometimes returns hairline parts a hair under the minimum (e.g. 0.011). Pull finite values into range
// instead of discarding a whole model; wrong lengths and non-numbers still fail validation.
function fit(values, min, max) {
  return Array.isArray(values) ? values.map(value => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : value) : values;
}

function label(value, length) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= length;
}

export function loadSpec(path) {
  const spec = JSON.parse(readFileSync(path, 'utf8'));
  requireSpec(spec && label(spec.title, 48), 'title must be 1–48 characters');
  requireSpec(typeof spec.accent === 'string' && /^#[\da-f]{6}$/i.test(spec.accent), 'accent must be a hex colour');
  requireSpec(numeric(spec.camera, 3, -12, 12) && Math.hypot(...spec.camera) >= 0.5, 'camera vector is invalid');
  requireSpec(numeric(spec.referenceBox, 4, 0, 1), 'reference box must use normalised image coordinates');
  const [left, top, right, bottom] = spec.referenceBox;
  requireSpec(right - left >= 0.05 && bottom - top >= 0.05, 'reference box is too small or reversed');
  requireSpec(Array.isArray(spec.checklist) && spec.checklist.length >= 10 && spec.checklist.length <= 12
    && spec.checklist.every(item => label(item, 180)), 'provide 10–12 visual checks');
  requireSpec(Array.isArray(spec.previousDraftGrades)
    && (spec.previousDraftGrades.length === 0 || spec.previousDraftGrades.length === spec.checklist.length)
    && spec.previousDraftGrades.every(grade => grade && ['yes', 'partial', 'no'].includes(grade.verdict)
      && label(grade.note, 180)), 'draft grades must follow checklist order');
  requireSpec(Array.isArray(spec.groups) && spec.groups.length === 6, 'provide a core and five removable assemblies');
  const names = new Set();
  let partCount = 0;
  for (const group of spec.groups) {
    requireSpec(group && label(group.name, 24) && label(group.detail, 80), 'assembly labels are invalid');
    requireSpec(!names.has(group.name), 'assembly names must be unique');
    names.add(group.name);
    requireSpec(numeric(group.direction, 3, -1, 1) && numeric(group.angle, 3, -180, 180), 'assembly transform is invalid');
    requireSpec(group === spec.groups[0] || Math.hypot(...group.direction) > 0.2, 'a removable assembly needs a travel direction');
    requireSpec(Array.isArray(group.parts) && group.parts.length > 0, 'every assembly needs geometry');
    partCount += group.parts.length;
    requireSpec(partCount <= 360, 'the model may contain up to 360 meshes');
    for (const part of group.parts) {
      if (part && typeof part === 'object') {
        part.at = fit(part.at, -9, 9);
        part.size = fit(part.size, 0.015, 10);
        part.rotate = fit(part.rotate, -360, 360);
      }
      requireSpec(part && geometry.includes(part.shape) && finishes.includes(part.finish), 'unknown shape or material');
      requireSpec(numeric(part.at, 3, -9, 9) && numeric(part.size, 3, 0.015, 10)
        && numeric(part.rotate, 3, -360, 360), 'a mesh transform is out of bounds');
    }
  }
  return spec;
}
