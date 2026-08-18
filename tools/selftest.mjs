#!/usr/bin/env node
// Does the pipeline still return the right shape?
//
// This tool has one dangerous failure mode: it always returns a plausible lump.
// A real capture has no ground truth to check against, so every bug reads as
// "the scan was mediocre" and a broken pipeline looks exactly like a soft one.
// make-splat-fixture.mjs is the answer to that — a synthetic scan of a shape
// whose answer is known in advance — and this is the fixture wired to
// assertions instead of to an eyeball.
//
// The interesting assertion is the last one. The fixture is generated twice,
// once clean and once with 4mm of fuzz displacing every sample along the
// surface normal, which is what a real splat trainer does: it fits splats to a
// BAND around the surface rather than to the surface. If 4mm of fuzz on a 20cm
// object moved the reconstructed bounding box more than a few millimetres, the
// pipeline would be reading the noise instead of the shape, and no amount of
// looking at a rendered pig would tell you.
//
//   node tools/selftest.mjs

import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = join(ROOT, 'tmp', 'selftest');
const TRIS = 800;

let failures = 0;
const check = (label, ok, detail = '') => {
  if (!ok) failures++;
  console.log(`${ok ? '  ok  ' : '  FAIL'} ${label}${detail ? `  ${detail}` : ''}`);
};

/** The GLB this writes: positions only, unindexed, one primitive per color group. */
function readGlb(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not a GLB`);
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8'));
  const prims = json.meshes[0].primitives;
  const boxes = prims.map((p) => json.accessors[p.attributes.POSITION]);
  const verts = boxes.reduce((n, a) => n + a.count, 0);
  const lo = [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i])));
  return { json, prims, verts, size: [0, 1, 2].map((i) => (hi[i] - lo[i]) * 1000) };
}

const run = (script, args) => execFileSync('node', [join(ROOT, script), ...args], { cwd: ROOT });

rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

const built = {};
for (const [name, fuzz] of [['clean', '0'], ['fuzzy', '0.004']]) {
  const ply = join(TMP, `${name}.ply`);
  const glb = join(TMP, `${name}.glb`);
  run('tools/make-splat-fixture.mjs', ['--out', ply, '--fuzz', fuzz]);
  run('splat2glb.mjs', ['--in', ply, '--out', glb, '--colors', '2', '--tris', String(TRIS)]);
  built[name] = readGlb(glb);
}

console.log('\nsplat2glb selftest\n');
for (const [name, m] of Object.entries(built)) {
  const tris = m.verts / 3;
  const dims = m.size.map((v) => v.toFixed(1)).join(' x ');
  check(`${name}: valid GLB, ${m.prims.length} primitive(s)`, m.prims.length === 2, `${dims} mm`);
  check(`${name}: hit the triangle budget`, tris === TRIS, `${tris} of ${TRIS}`);
  check(`${name}: unindexed, whole triangles`, m.verts % 3 === 0);
  // The fixture is a capsule body with four legs, two ears and a snout, and it
  // is built about 20cm long. A reconstruction that lost the legs or ran away
  // under smoothing fails here rather than looking merely disappointing.
  check(`${name}: about the right size`, m.size[2] > 150 && m.size[2] < 250, `${m.size[2].toFixed(1)}mm long`);
  check(`${name}: found both color groups`, new Set(m.json.materials.map((x) => JSON.stringify(x.pbrMetallicRoughness?.baseColorFactor))).size === 2);
}

// 4mm of fuzz is roughly what a phone capture of a small object looks like.
const drift = built.clean.size.map((v, i) => Math.abs(v - built.fuzzy.size[i]));
check('4mm of fuzz moves the box less than 10mm', Math.max(...drift) < 10,
  `drift ${drift.map((v) => v.toFixed(1)).join(' / ')} mm`);

console.log(failures ? `\n${failures} failed\n` : '\nall passed\n');
process.exit(failures ? 1 : 0);
