import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Entity, GameState } from '../types';

const turn = Math.PI / 2;
const cream = '#fff4cc';
const brass = '#ffca67';
const ink = '#55373a';
const plum = '#81589a';
const teal = '#178b86';

export function keyColor(sign: string): string {
  return sign === '2' ? '#f24344' : sign === '3' ? '#2582e0' : '#ffbf16';
}

// Bake the paper layers into a single coloured mesh for each moving part.
function paint(geometry: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0) {
  const piece = geometry.index ? geometry.toNonIndexed() : geometry;
  const rgb = new THREE.Color(color);
  const colors = new Float32Array(piece.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
  piece.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return piece.translate(x, y, z);
}

function block(w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
  return paint(new RoundedBoxGeometry(w, h, d, 1, 0.095), color, x, y, z);
}

function disc(r: number, h: number, color: string, x: number, y: number, z: number, sides = 24) {
  return paint(new THREE.CylinderGeometry(r, r, h, sides), color, x, y, z);
}

function cutout(shape: THREE.Shape, color: string, y: number) {
  return paint(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.012,
      bevelEnabled: false,
      curveSegments: 6,
    }).rotateX(-turn),
    color,
    0,
    y,
  );
}

function chevron() {
  const shape = new THREE.Shape();
  shape
    .moveTo(-0.18, 0.25)
    .lineTo(-0.013, 0.25)
    .lineTo(0.19, 0)
    .lineTo(-0.013, -0.25)
    .lineTo(-0.18, -0.25)
    .lineTo(0.014, 0)
    .closePath();
  return cutout(shape, cream, 0);
}

function belt() {
  const pieces = [block(0.99, 0.09, 0.9, '#295550', 0, 0.05, 0), block(0.985, 0.055, 0.72, teal, 0, 0.1, 0)];
  for (const z of [-0.401, 0.401]) {
    pieces.push(block(0.99, 0.075, 0.105, '#6bcec1', 0, 0.11, z));
    for (const x of [-0.365, 0.365]) pieces.push(disc(0.036, 0.025, brass, x, 0.15, z, 10));
  }
  return mergeGeometries(pieces);
}

function stone(elbow: boolean) {
  const pieces = [
    block(0.94, 0.116, 0.94, '#523d63', 0, 0.058, 0),
    block(0.925, 0.103, 0.925, '#b89ac7', 0, 0.097, 0),
    block(0.858, 0.055, 0.858, plum, 0, 0.134, 0),
  ];
  for (const z of [-0.34, 0.34]) {
    for (const x of [-0.34, 0.34]) pieces.push(disc(0.032, 0.016, brass, x, 0.164, z, 10));
  }
  for (const [w, y, color] of [
    [0.16, 0.162, '#4e325c'],
    [0.104, 0.174, cream],
  ] as const) {
    if (!elbow) {
      pieces.push(block(0.92, 0.014, w * 2, color, 0, y + 0.007, 0));
      continue;
    }
    const path = new THREE.Shape();
    path
      .moveTo(0.46, w)
      .lineTo(0.21, w)
      .quadraticCurveTo(-w, w, -w, -0.21)
      .lineTo(-w, -0.46)
      .lineTo(w, -0.46)
      .lineTo(w, -0.21)
      .quadraticCurveTo(w, -w, 0.21, -w)
      .lineTo(0.46, -w)
      .closePath();
    pieces.push(cutout(path, color, y));
  }
  return mergeGeometries(pieces);
}

function buttonBase() {
  return mergeGeometries([
    disc(0.431, 0.086, ink, 0, 0.043, 0),
    disc(0.423, 0.049, brass, 0, 0.09, 0),
    disc(0.376, 0.03, '#714646', 0, 0.101, 0),
  ]);
}

function buttonCap(isBelt: boolean) {
  const pieces = [
    disc(0.339, 0.135, isBelt ? '#166860' : '#58416b', 0, -0.079, 0),
    disc(0.338, 0.048, isBelt ? teal : plum, 0, -0.024, 0),
  ];
  if (isBelt) {
    for (const x of [-0.09, 0.09]) pieces.push(chevron().scale(0.63, 1, 0.63).translate(x, 0.001, 0));
  } else {
    const arrow = new THREE.Shape();
    arrow.absarc(0, 0, 0.205, -0.85, 4.05, false).absarc(0, 0, 0.109, 4.05, -0.85, true).closePath();
    const tip = new THREE.Shape();
    tip.moveTo(0.017, -0.064).lineTo(0.21, -0.088).lineTo(0.097, -0.25).closePath();
    pieces.push(cutout(arrow, cream, 0.001), cutout(tip, cream, 0.004));
  }
  return mergeGeometries(pieces);
}

const corners = [
  [-0.277, -0.277],
  [0.277, -0.277],
  [-0.277, 0.277],
  [0.277, 0.277],
];

function trapBase() {
  const sign = new THREE.Shape();
  sign.moveTo(0, 0.298).lineTo(0.27, -0.18).lineTo(-0.27, -0.18).closePath();
  return mergeGeometries([
    block(0.9, 0.094, 0.9, '#934432', 0, 0.048, 0),
    block(0.855, 0.072, 0.855, '#ffba74', 0, 0.089, 0),
    ...corners.map(([x, z]) => disc(0.094, 0.012, ink, x, 0.126, z, 14)),
    cutout(sign, '#da4537', 0.126),
    block(0.066, 0.02, 0.162, cream, 0, 0.143, -0.049),
    disc(0.036, 0.02, cream, 0, 0.145, 0.105, 10),
  ]);
}

function raisedTrap() {
  const pieces = [block(0.85, 0.072, 0.85, '#dc392d', 0, 0.023, 0)];
  for (const [x, z] of [...corners, [0, 0]]) {
    pieces.push(
      disc(0.124, 0.035, ink, x, 0.06, z, 10),
      paint(new THREE.ConeGeometry(0.112, 0.37, 7), cream, x, 0.26, z),
    );
  }
  return mergeGeometries(pieces);
}

// Matching silhouettes keep pairs identifiable even with limited colour vision.
function keyOrLock(sign: string, lock: boolean) {
  const color = keyColor(sign);
  const sides = sign === '2' ? 4 : sign === '3' ? 6 : 24;
  if (lock) {
    return mergeGeometries([
      paint(new THREE.TorusGeometry(0.19, 0.062, 8, 20), ink, 0, 0.12, 0),
      block(0.668, 0.484, 0.273, ink, 0, -0.112, 0),
      block(0.634, 0.458, 0.27, color, 0, -0.096, 0.039),
      disc(0.108, 0.028, ink, 0, 0, 0, sides)
        .rotateX(turn)
        .rotateZ(sign === '2' ? turn / 2 : 0)
        .translate(0, -0.049, 0.177),
      block(0.089, 0.17, 0.029, ink, 0, -0.17, 0.177),
    ]);
  }
  const shadow = sign === '2' ? '#9f3030' : sign === '3' ? '#214972' : '#a05c16';
  return mergeGeometries([
    paint(new THREE.TorusGeometry(0.156, 0.082, 8, sides), shadow, 0, 0.19, -0.028),
    paint(new THREE.TorusGeometry(0.156, 0.068, 10, sides), color, 0, 0.19, 0.009),
    block(0.151, 0.449, 0.1, shadow, 0, -0.173, -0.034),
    block(0.124, 0.437, 0.12, color, 0, -0.168, 0),
    block(0.206, 0.11, 0.089, shadow, 0.101, -0.336, -0.034),
    block(0.185, 0.097, 0.117, color, 0.101, -0.331, 0),
    block(0.137, 0.077, 0.117, color, 0.087, -0.173, 0),
  ]);
}

export function createMechanisms(state: GameState) {
  const root = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const updates: ((time: number, dt: number) => void)[] = [];
  // The landscape extends beyond the board. Do not expose entities outside
  // the original tilemap crop (for example the unused trap in map29).
  const visible = state.entities.filter((e) => {
    const col = Math.round(e.pos.x / state.tileSize),
      row = Math.round(e.pos.y / state.tileSize);
    return !e.dead && col >= 0 && col < state.tilemap.cols && row >= 0 && row < state.tilemap.rows;
  });
  const ofKind = (...kinds: Entity['kind'][]) => visible.filter((e) => kinds.includes(e.kind));

  // One draw per part, independently of the number of mechanisms in a level.
  function batch(
    entities: Entity[],
    model: () => THREE.BufferGeometry,
    pose?: (
      piece: THREE.Object3D,
      e: Entity,
      index: number,
      time: number,
      dt: number,
      mesh: THREE.InstancedMesh,
    ) => void,
  ) {
    if (!entities.length) return;
    const mesh = new THREE.InstancedMesh(model(), material, entities.length);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    root.add(mesh);
    const pieces = entities.map((e) => {
      const piece = new THREE.Object3D();
      piece.position.set(Math.round(e.pos.x / state.tileSize), 0, Math.round(e.pos.y / state.tileSize));
      return piece;
    });
    function draw(time: number, dt: number) {
      let count = 0;
      pieces.forEach((piece, index) => {
        const entity = entities[index];
        if (entity.dead) return;
        pose?.(piece, entity, index, time, dt, mesh);
        if (!piece.visible) return;
        piece.updateMatrix();
        mesh.setMatrixAt(count++, piece.matrix);
      });
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
    draw(0, 0);
    if (pose) updates.push(draw);
  }

  const traps = ofKind('trap');
  batch(traps, trapBase);
  batch(traps, raisedTrap, (piece, e, _, _time, dt) => {
    piece.visible = Boolean(e.data.isSharp);
    if (!piece.visible) {
      piece.scale.y = 0;
      return;
    }
    piece.position.y = 0.149;
    piece.scale.y = dt ? Math.min(1, piece.scale.y + dt * 9) : 1;
  });

  for (const kind of ['stone', 'stoneAngle'] as const) {
    const stones = ofKind(kind);
    const signs = stones.map((e) => Number(e.data.sign ?? 1));
    const angles = signs.map((s) => -(s - 1) * turn);
    batch(
      stones,
      () => stone(kind === 'stoneAngle'),
      (piece, e, index, _, dt) => {
        // Sign 1 opens left/right, or right/down for elbows. Each step turns clockwise.
        const sign = Number(e.data.sign ?? 1);
        if (sign !== signs[index]) {
          const cycle = kind === 'stone' ? 2 : 4;
          angles[index] -= ((sign - signs[index] + cycle) % cycle) * turn;
          signs[index] = sign;
        }
        piece.rotation.y = dt ? Math.max(angles[index], piece.rotation.y - dt * 12) : angles[index];
      },
    );
  }

  const belts = ofKind('conveyorX', 'conveyorY');
  batch(belts, belt, (piece, e) => {
    piece.rotation.y = e.kind === 'conveyorY' ? -turn : 0;
  });
  batch(
    belts.flatMap((e) => [e, e, e]),
    chevron,
    (piece, e, index, time) => {
      const vertical = e.kind === 'conveyorY';
      const direction = Number(e.data.direction1 ?? 0) === 0 ? -1 : 1;
      const along = (((time * 0.83 + index / 3) % 1) - 0.5) * 1.2;
      piece.rotation.y = (vertical ? -turn : 0) + (direction === 1 ? 0 : Math.PI);
      piece.position[vertical ? 'z' : 'x'] =
        Math.round((vertical ? e.pos.y : e.pos.x) / state.tileSize) + along * direction;
      piece.position.y = 0.131;
      piece.scale.setScalar(THREE.MathUtils.clamp((0.48 - Math.abs(along)) / 0.18, 0, 1));
      piece.visible = piece.scale.x > 0;
    },
  );

  batch(ofKind('conveyorButton', 'stoneButton'), buttonBase);
  const light = new THREE.Color('#ffffff');
  const dim = new THREE.Color('#aba4a7');
  for (const kind of ['conveyorButton', 'stoneButton'] as const) {
    const buttons = ofKind(kind);
    batch(
      buttons,
      () => buttonCap(kind === 'conveyorButton'),
      (piece, e, index, _, dt, cap) => {
        const open = Boolean(e.data.open);
        const height = open ? 0.232 : 0.127;
        piece.position.y = dt ? THREE.MathUtils.damp(piece.position.y, height, 28, dt) : height;
        cap.setColorAt(index, open ? light : dim);
        cap.instanceColor!.needsUpdate = true;
      },
    );
  }

  const keys = ofKind('key', 'lock');
  for (const sign of new Set(keys.map((e) => String(e.data.sign ?? 1)))) {
    for (const kind of ['key', 'lock'] as const) {
      const matches = keys.filter((e) => e.kind === kind && String(e.data.sign ?? 1) === sign);
      batch(
        matches,
        () => keyOrLock(sign, kind === 'lock'),
        (piece, e, _, time) => {
          const lock = e.kind === 'lock';
          piece.position.z = Math.round(e.pos.y / state.tileSize) + 0.15;
          piece.position.y = lock ? 0.327 : 0.33 + 0.044 * Math.sin(time * 3 + e.id);
          piece.rotation.set(-0.86, 0, lock ? 0 : -0.82 + 0.08 * Math.sin(time * 2.3 + e.id));
        },
      );
    }
  }

  return {
    root,
    update(time: number, dt: number) {
      for (const draw of updates) draw(time, dt);
    },
  };
}
