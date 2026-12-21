import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {loadSpec} from '../src/spec.mjs';

const base = JSON.parse(readFileSync(new URL('../examples/jellyfish.json', import.meta.url), 'utf8'));
const load = mutate => {
  const spec = structuredClone(base);
  mutate(spec);
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'spec-')), 'model.json');
  writeFileSync(file, JSON.stringify(spec));
  return loadSpec(file);
};

test('hairline and slightly out-of-range mesh values are clamped, not rejected', () => {
  const spec = load(model => {
    const part = model.groups[1].parts[0];
    part.size = [0.2, 0.008, 0.2];
    part.at = [9.4, 0, 0];
    part.rotate = [0, 400, 0];
  });
  const part = spec.groups[1].parts[0];
  assert.deepEqual(part.size, [0.2, 0.015, 0.2]);
  assert.equal(part.at[0], 9);
  assert.equal(part.rotate[1], 360);
});

test('malformed mesh values still fail validation', () => {
  assert.throws(() => load(model => {model.groups[1].parts[0].size = [0.2, 0.2];}), /out of bounds/);
  assert.throws(() => load(model => {model.groups[1].parts[0].at = [0, 'x', 0];}), /out of bounds/);
});
