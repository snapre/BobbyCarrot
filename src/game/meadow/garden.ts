import * as T from 'three';
import type { Board, View } from './layout';
import { createGrass, type Shade } from './grass';
import { Shapes, randomSequence } from './shapes';
import { createCottage } from './cottage';
import { createFarm } from './farm';

export function createGarden(root: T.Group, board: Board, view: View, seed: number) {
  const forms = new Shapes();
  const rng = randomSequence(seed);
  const shade: Shade[] = [];
  const ticks: ((time: number) => void)[] = [];
  const { left, right, back, front, span, depth, cx } = view;
  const { minX, minZ, maxZ } = board;
  const margin = minX - 0.5 - left;
  const headroom = minZ - 0.5 - back;
  const unit = Math.min(depth / 13, span / 14, 1.68);
  const pick = (a: number[]) => a[Math.floor(rng() * a.length)];
  const foliage = [0x78b82c, 0x8ec82f, 0x93c937, 0x74b438, 0x69a736];

  function crown(x: number, y: number, z: number, r: number) {
    forms.add('puff', 0x69a036, [x, y, z], [0.94 * r, 0.95 * r, 0.88 * r]);
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4;
      const dy = (i / 14 - 0.45) * 1.52;
      const d = 0.71 * Math.sqrt(1 - dy * dy);
      const s = r * (0.36 + 0.19 * rng());
      forms.add(
        'puff',
        pick(foliage),
        [x + r * d * Math.cos(a), y + r * 0.73 * dy, z + r * d * Math.sin(a)],
        [s, s * (0.81 + rng() * 0.19), s],
        [0.07, a, 0.2],
      );
    }
  }
  function tree(x: number, z: number, s: number) {
    shade.push([x + 0.49 * s, z + 0.69 * s, 1.55 * s, 1.47 * s, 1], [x, z, 0.53 * s, 0.43 * s, 1]);
    forms.add('bark', 0x573a36, [x, 0.64 * s - 0.06, z], [0.094 * s, 1.47 * s, 0.104 * s], [0, 0, 0.084]);
    crown(x - 0.06 * s, 1.46 * s, z, 0.69 * s);
  }
  function shrub(x: number, z: number, s: number) {
    shade.push([x + 0.2 * s, z + 0.25 * s, 1.74 * s, 1.48 * s, 0.98]);
    crown(x, 0.48 * s, z, s);
  }
  function stones(x: number, z: number, s: number) {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.7,
        b = i === 0 ? s : (0.34 + 0.23 * rng()) * s;
      const u = x + (i === 0 ? 0 : Math.cos(a) * s),
        v = z + (i === 0 ? 0 : Math.sin(a) * s);
      shade.push([u + 0.12 * b, v + 0.11 * b, b * 1.6, b * 1.53, 0.91]);
      forms.add(
        'ball',
        pick([0xb1a7ad, 0xb3a7a2, 0x938b98]),
        [u, b * 0.31, v],
        [b, b * 0.68, b * 0.92],
        [0.17, a, 0.2],
      );
      if (i === 0) {
        for (let n = 0; n < 6; n++) {
          const theta = n * 2.39,
            d = n === 0 ? 0 : 0.53;
          forms.add(
            'puff',
            pick(foliage),
            [u + d * b * Math.sin(theta), b * (0.92 - d * 0.26), v + d * b * Math.cos(theta)],
            [b * 0.54, b * 0.28, b * 0.48],
            [0.23 * d, theta, 0.1],
          );
        }
      }
    }
  }

  function post(x: number, z: number, s: number) {
    const h = s * (0.74 + rng() * 0.05);
    forms.add('post', 0x835a43, [x, h * 0.5 - 0.044, z], [s * 0.229, h + 0.105, s * 0.231], [0, 0.097, 0.028]);
    forms.add('bud', 0x422936, [x, h * 0.72, z + 0.119 * s], [0.035 * s, 0.035 * s, 0.026 * s]);
    shade.push([x, z, s * 0.56, s * 0.5, 0.9]);
  }
  function bars(x: number, z: number, dx: number, dz: number, s: number) {
    for (const h of [0.23, 0.54]) {
      forms.add(
        'beam',
        0x946644,
        [x + dx * 0.5, h * s, z + dz * 0.5],
        [Math.hypot(dx, dz), 0.142 * s, 0.134 * s],
        [0, -Math.atan2(dz, dx), 0],
      );
    }
    shade.push([x + dx * 0.5, z + dz * 0.5, Math.abs(dx) * 0.6 + 0.24 * s, Math.abs(dz) * 0.6 + 0.24 * s, 0.44]);
  }
  function fence(x: number, z: number, dx: number, dz: number, n: number, s: number) {
    for (let i = 0; i <= n; i++) {
      const u = x + (dx * i) / n,
        v = z + (dz * i) / n;
      post(u, v, s);
      if (i < n) bars(u, v, dx / n, dz / n, s);
    }
  }
  // Interior pieces follow the collision map exactly, including isolated posts.
  for (const { x, z, wall } of board.cells) {
    if (!wall) continue;
    let connected = false;
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      if (board.kind(x + dx, z + dz) !== 'wall') continue;
      connected = true;
      if (dx + dz > 0) bars(x, z, dx, dz, 0.89);
    }
    if (connected) post(x, z, 0.89);
    else fence(x - 0.32, z, 0.64, 0, 1, 0.87);
  }

  const small = Math.min(unit * 0.86, headroom * 0.66);
  const farm = createFarm();
  farm.scale.setScalar(small * 0.99);
  farm.position.set(cx - span * 0.164, 0, back + 0.14 * small);
  farm.rotation.y = 0.17;
  root.add(farm);
  shade.push([farm.position.x, back + 0.29 * small, small * 2.76, small * 1.34, 0.91]);
  fence(cx - span * 0.303, back + 0.72 * small, span * 0.592, 0, Math.ceil((span * 0.54) / unit), small * 0.91);
  // A short trough, iron-bound rain barrel and a pair of corner trees.
  const bx = cx + span * 0.216;
  for (const side of [-1, 1]) {
    forms.add(
      'beam',
      0x98684d,
      [bx - 1.19 * small, 0.34 * small, back + side * 0.24 * small],
      [1.17 * small, 0.38 * small, 0.082 * small],
    );
    forms.add(
      'beam',
      0x80543e,
      [bx - (1.19 + side * 0.53) * small, 0.25 * small, back],
      [0.1 * small, 0.53 * small, 0.46 * small],
    );
  }
  forms.add('beam', 0x7eb9c3, [bx - 1.19 * small, 0.4 * small, back], [1.02 * small, 0.1 * small, 0.5 * small]);
  forms.add('bark', 0xab7151, [bx, 0.38 * small, back], [0.41 * small, 0.79 * small, 0.39 * small]);
  for (const y of [0.21, 0.64])
    forms.add(
      'ring',
      0x523941,
      [bx, y * small, back],
      [(0.437 - y * 0.132) * small, (0.437 - y * 0.132) * small, 0.31 * small],
      [Math.PI / 2, 0, 0],
    );
  shade.push([bx, back, 0.94 * small, 0.91 * small, 0.84], [bx - small, back, 1.28 * small, 0.78 * small, 0.81]);
  tree(left + span * 0.087, back + 0.77 * small, small * 0.92);
  tree(left + span * 0.152, back + 0.43 * small, 0.72 * small);
  tree(right - span * 0.091, back + 0.49 * small, small * 0.96);

  const cottage = createCottage();
  const wide = margin > unit * 2.98;
  const side = Math.min(unit, margin / 2.74);
  const s = wide ? unit * 0.78 : Math.min(headroom * 0.342, unit * 0.89);
  cottage.root.scale.setScalar(s);
  const hx = wide ? left + margin * 0.646 : left + span * 0.17;
  const hz = wide ? back + depth * 0.39 : minZ - 0.62 - 1.36 * s;
  cottage.root.position.set(hx, -0.022, hz);
  cottage.root.rotation.y = 0.34;
  shade.push([hx + 0.22 * s, hz + 0.27 * s, 2.07 * s, 1.72 * s, 0.99], [hx, hz, 1.47 * s, 1.46 * s, 0.82]);
  root.add(cottage.root);
  ticks.push(cottage.update);
  if (wide) {
    tree(left + 0.87 * side, back + depth * 0.212, side * 0.75);
    tree(right - 1.91 * side, back + depth * 0.206, side * 0.94);
    stones(left + margin * 0.76, back + depth * 0.166, side * 0.6);
    shrub(left + 0.82 * side, back + depth * 0.454, side * 0.53);
    shrub(right - 2 * side, back + depth * 0.287, side * 0.6);
    shrub(right - 0.91 * side, back + depth * 0.708, side * 0.47);
    fence(left + 0.47 * side, back + depth * 0.264, 0, depth * 0.415, 6, side * 0.68);
  }
  if (side > 0.365) {
    stones(left + margin * 0.42, front - 0.198 * depth, side * 0.86);
    shrub(left + margin * 0.46 + side, front - 0.173 * depth, side * 0.37);
    stones(right - margin * 0.51, back + depth * 0.476, side * 0.8);
    shrub(right - margin * 0.6, back + depth * 0.722, side * 0.4);
    shrub(right - margin * 0.58, back + depth * 0.522, side * 0.24);
  }
  // On narrow screens the outer verge can disappear. Tuck a few low
  // silhouettes into unused corners only when their full footprint is free.
  if (side <= 0.365) {
    for (const [u, v, scale] of [
      [0.165, 0.789, 0.73],
      [0.848, 0.665, 0.55],
      [0.805, 0.82, 0.31],
      [0.119, 0.475, 0.34],
    ]) {
      const x = left + u * span,
        z = back + v * depth,
        s = unit * scale;
      const room = 0.66 + 1.62 * s;
      if (board.cells.some((cell) => Math.abs(x - cell.x) < room && Math.abs(z - cell.z) < room)) continue;
      if (scale > 0.45) stones(x, z, s);
      else shrub(x, z, s);
    }
  }
  if (front - maxZ > unit * 1.1) fence(cx + 0.183 * span, front - 0.36 * unit, span * 0.23, -0.04, 4, unit * 0.74);

  // A scattering of clover and little buttercups at the grazing line.
  for (let j = 0; j < Math.min(280, span * depth * 1.21); j++) {
    const x = left + span * rng(),
      z = back + depth * rng();
    const color = pick([0xfffbe9, 0xfffffa, 0xfffcf4, 0xffd043, 0xf9d657]);
    for (let i = 0; i < 4; i++) {
      const u = x + (rng() - 0.5) * 0.92,
        v = z + (rng() - 0.5) * 0.86;
      if (
        (((u - cx) * 2) / span) ** 4 + (((v - back) * 2) / depth - 1) ** 4 > 0.52 ||
        board.kind(Math.round(u), Math.round(v)) !== 'grass'
      )
        continue;
      const b = (0.014 + rng() * 0.022) * unit;
      forms.add('bud', color, [u, 0.165 + 0.036 * rng(), v], [b, b * 0.94, b]);
    }
  }
  // Small woolly wisps over the far boundary, clear of the walkable area.
  const cloud = new T.Group();
  const cloudForms = new Shapes();
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4;
    const size = 0.25 + 0.21 * rng();
    const x = i < 15 ? 0.89 * Math.sin(a) : 0.47 * Math.sin(a);
    const z = i < 15 ? 0.36 * Math.cos(a) : 0.19 * Math.cos(a);
    const y = i < 15 ? rng() * 0.15 : 0.29 + rng() * 0.31;
    cloudForms.add('ball', 0xfffaff, [x, y, z], [size, 0.83 * size, size]);
  }
  cloudForms.finish(cloud);
  cloud.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.castShadow = m.receiveShadow = false;
      m.material.emissive.setHex(0x777299);
    }
  });
  cloud.scale.setScalar(small * 0.91);
  root.add(cloud);
  ticks.push((t) => {
    cloud.position.set(
      cx + span * (0.176 + 0.071 * Math.sin(t * 0.065)),
      (1.05 + 0.066 * Math.sin(t * 0.94)) * small,
      back - 0.37 * small,
    );
  });
  forms.finish(root);
  ticks.push(createGrass(root, view, board, shade, seed));
  return (time: number) => {
    for (const tick of ticks) tick(time);
  };
}
