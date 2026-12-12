import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameState } from '../types';
import { randomSequence, Shapes, tau } from './shapes';
import { createRabbit } from './rabbit';
import { createMechanisms } from './mechanisms';

export function carrotGeometry() {
  const pieces: T.BufferGeometry[] = [];
  function color(g: T.BufferGeometry, tint: number) {
    const rgb = new T.Color(tint);
    const colors = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
    pieces.push(g.setAttribute('color', colors));
    return g;
  }
  const body = new T.LatheGeometry(
    [
      [0, -0.35],
      [0.038, -0.34],
      [0.115, -0.205],
      [0.197, 0.02],
      [0.218, 0.14],
      [0.2, 0.211],
      [0.148, 0.257],
      [0.05, 0.267],
      [0, 0.264],
    ].map(([r, y]) => new T.Vector2(r, y)),
    20,
  );
  color(body, 0xff741c);
  for (const [x, y, z, r] of [
    [0.109, 0.106, 0.181, 0.078],
    [-0.092, -0.016, 0.166, 0.069],
    [0.061, -0.145, 0.118, 0.047],
  ]) {
    color(new T.SphereGeometry(1, 10, 6), 0xd84305)
      .scale(r, 0.013, 0.012)
      .rotateY(x * 4.7)
      .translate(x, y, z);
  }
  color(new T.SphereGeometry(1, 10, 6), 0xffbd40)
    .scale(0.03, 0.059, 0.014)
    .rotateY(-0.64)
    .translate(-0.118, 0.132, 0.177);
  for (const i of [-1, 0, 1]) {
    const leaf = new T.SphereGeometry(1, 11, 8).scale(0.072, i === 0 ? 0.183 : 0.163, 0.052);
    color(leaf, [0x479b32, 0x8bd72e, 0x36aa35][i + 1])
      .translate(0, 0.105, 0)
      .rotateZ(i * 0.84)
      .translate(0, 0.276, 0.015 * i);
  }
  return mergeGeometries(pieces).translate(0, -0.055, 0);
}

// One continuous profile from loose topsoil down to the shaded root cavity.
// The carrot hides the opening until it is picked.
function plantingHoleGeometry() {
  const profile = [
    [0.38, -0.062, 0x855039],
    [0.325, -0.012, 0xb37446],
    [0.27, 0.036, 0xd7975e],
    [0.223, 0.047, 0xe0a16b],
    [0.192, 0.022, 0x995336],
    [0.173, -0.047, 0x743a27],
    [0.129, -0.125, 0x442332],
    [0, -0.166, 0x29182a],
  ];
  const rim = new T.LatheGeometry(
    profile.map(([radius, y]) => new T.Vector2(radius, y)),
    32,
  );
  const pos = rim.attributes.position;
  const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
  const dye = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const a = rim.attributes.uv.getX(i) * tau;
    const ripple = 0.056 * Math.sin(5 * a) + 0.037 * Math.cos(9 * a + 1) + 0.019 * Math.sin(13 * a);
    const [r, y, tint] = profile[i % profile.length];
    pos.setXYZ(i, pos.getX(i) * (1 + ripple), y + ripple * r * 0.6, pos.getZ(i) * (1 + ripple));
    dye.setHex(tint).multiplyScalar(1 + ripple * 1.8);
    colors.setXYZ(i, dye.r, dye.g, dye.b);
  }
  rim.setAttribute('color', colors);
  const pieces: T.BufferGeometry[] = [rim];
  const rng = randomSequence(41);
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4 + rng() * 0.38;
    const d = 0.269 + rng() * 0.132;
    const s = 0.019 + rng() * 0.033;
    const clod = new T.SphereGeometry(1, 7, 5)
      .scale(s * 1.2, s * 0.8, s)
      .rotateY(a)
      .translate(d * Math.sin(a), Math.max(-0.031, 0.03 - (d - 0.27) * 0.84), d * Math.cos(a));
    const rgb = new T.BufferAttribute(new Float32Array(clod.attributes.position.count * 3), 3);
    dye.setHex(i % 2 ? 0xad673c : 0xe2a065);
    for (let j = 0; j < rgb.count; j++) rgb.setXYZ(j, dye.r, dye.g, dye.b);
    pieces.push(clod.setAttribute('color', rgb));
  }
  return mergeGeometries(pieces);
}

function gateway() {
  const root = new T.Group();
  const arch = new Shapes();
  const door = new Shapes();
  arch.add('ball', 0x834634, [0, 0.346, 0], [0.5, 0.52, 0.26]);
  arch.add('beam', 0x985638, [0, 0.237, 0], [0.986, 0.49, 0.46]);
  arch.add('beam', 0xffc763, [0, 0.07, 0.215], [1.024, 0.13, 0.412]);
  for (let n = -3; n <= 3; n++) {
    const a = n * 0.435;
    arch.add(
      'ball',
      n % 2 ? 0x609d33 : 0x8fc539,
      [0.47 * Math.sin(a), 0.34 + 0.49 * Math.cos(a), 0],
      [0.146, 0.16, 0.275],
    );
    if (n % 2)
      arch.add('bud', 0xffd13a, [0.47 * Math.sin(a), 0.381 + 0.491 * Math.cos(a), 0.231], [0.057, 0.059, 0.065]);
  }
  arch.add('ring', 0xffc974, [0, 0.386, 0.21], [0.334, 0.36, 0.35]);
  door.add('ball', 0x279d86, [0, 0.37, 0.242], [0.305, 0.33, 0.04]);
  door.add('beam', 0x247d6a, [0, 0.51, 0.313], [0.241, 0.196, 0.074]);
  door.add('ring', 0x683634, [0, 0.479, 0.341], [0.094, 0.119, 0.09]);
  door.add('beam', 0xffc229, [0, 0.362, 0.357], [0.265, 0.199, 0.098]);
  door.add('ball', 0x844638, [0, 0.367, 0.403], [0.039, 0.062, 0.016]);
  const closed = new T.Group();
  door.finish(closed);
  arch.finish(root);
  const opening = new T.Mesh(new T.CircleGeometry(0.302, 32), new T.MeshBasicMaterial({ color: 0xfff7ab }));
  opening.position.set(0, 0.38, 0.268);
  root.add(closed, opening);
  root.rotation.x = -0.37;
  return { root, closed, opening };
}

function shadowStamp() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        vec2 p = vUv*2.-1.;
        gl_FragColor = vec4(.046,.018,.071,.58*pow(max(0.,1.-dot(p,p)),1.56));
      }`,
  });
}

export function createActors(parent: T.Group, state: GameState) {
  const bunny = createRabbit();
  const devices = createMechanisms(state);
  parent.add(bunny.root, devices.root);
  const carrots = state.entities
    .filter((e) => e.kind === 'carrot')
    .map((entity) => ({
      entity,
      x: Math.round(entity.pos.x / state.tileSize),
      z: Math.round(entity.pos.y / state.tileSize),
      // Loading an already harvested plot must not replay the pickup effect.
      pickedAt: entity.dead ? -Infinity : undefined,
    }));
  const soil = new T.InstancedMesh(
    plantingHoleGeometry(),
    new T.MeshLambertMaterial({ vertexColors: true }),
    carrots.length,
  );
  soil.receiveShadow = true;
  const placement = new T.Matrix4();
  carrots.forEach(({ x, z }, i) => {
    soil.setMatrixAt(i, placement.makeRotationY(i * 2.4).setPosition(x, 0, z));
  });
  const crop = new T.InstancedMesh(carrotGeometry(), new T.MeshLambertMaterial({ vertexColors: true }), carrots.length);
  crop.castShadow = true;
  crop.frustumCulled = false;
  const shadow = new T.Mesh(new T.PlaneGeometry(1.05, 0.83).rotateX(-Math.PI / 2), shadowStamp());
  const gates = state.entities
    .filter((e) => !e.dead && (e.kind === 'channel' || e.kind === 'goal'))
    .map((e) => {
      const gate = gateway();
      gate.root.position.set(Math.round(e.pos.x / state.tileSize), 0.042, Math.round(e.pos.y / state.tileSize) + 0.212);
      parent.add(gate.root);
      return { ...gate, open: e.kind === 'goal' || state.channelOpen };
    });
  const platforms = state.entities.filter(
    (e) =>
      !e.dead &&
      ['trap', 'stone', 'stoneAngle', 'conveyorButton', 'stoneButton', 'conveyorX', 'conveyorY'].includes(e.kind),
  );
  const spark = new T.InstancedMesh(new T.OctahedronGeometry(0.065), new T.MeshBasicMaterial({ color: 0xfff899 }), 96);
  spark.frustumCulled = false;
  parent.add(shadow, soil, crop, spark);
  const pose = new T.Object3D();
  function glitter(x: number, y: number, z: number, t: number) {
    if (spark.count >= 96) return;
    pose.position.set(x, y, z);
    pose.rotation.set(0, t * 3, 0.24);
    pose.scale.set(t, t * 1.5, t);
    pose.updateMatrix();
    spark.setMatrixAt(spark.count++, pose.matrix);
  }
  return (time: number, dt: number) => {
    devices.update(time, dt);
    const px = state.player.pos.x / state.tileSize,
      pz = state.player.pos.y / state.tileSize;
    let lift = 0;
    for (const e of platforms) {
      const distance = Math.hypot(Math.round(e.pos.x / state.tileSize) - px, Math.round(e.pos.y / state.tileSize) - pz);
      if (distance < 0.86) lift = Math.max(lift, Math.min(1, (0.86 - distance) * 2.1) * 0.146);
    }
    bunny.root.position.set(px, lift + 0.012, pz);
    bunny.update(state, time, dt);
    shadow.position.set(px, lift + 0.016, pz);
    crop.count = spark.count = 0;
    for (const plot of carrots) {
      const { x, z } = plot;
      if (plot.entity.dead) {
        plot.pickedAt ??= time;
        const t = (time - plot.pickedAt) / 0.52;
        if (t < 1)
          for (let i = 0; i < 10; i++) {
            const a = (i * tau) / 10;
            glitter(
              x + Math.sin(a) * t * 0.78,
              0.36 + t * 2 - t * t + 0.31 * Math.sin(a),
              z + Math.cos(a) * t * 0.66,
              1 - t * t,
            );
          }
        continue;
      }
      pose.position.set(x, 0.149, z);
      pose.rotation.set(0, Math.sin(x * 5 + z * 3) * 0.32, 0);
      pose.scale.set(1.18, 1.26, 1.18);
      pose.updateMatrix();
      crop.setMatrixAt(crop.count++, pose.matrix);
    }
    for (const gate of gates) {
      gate.open ||= state.channelOpen;
      gate.opening.visible = gate.open;
      gate.closed.visible = !gate.open;
      if (!gate.open) continue;
      for (let i = 0; i < 14; ++i) {
        const f = (i / 14 + time * 0.61) % 1;
        const a = i * 2.4 + f * 2;
        glitter(
          gate.root.position.x + 0.488 * Math.cos(a),
          0.18 + f * 1.26,
          gate.root.position.z + 0.24 * Math.sin(a),
          Math.sin(f * Math.PI),
        );
      }
    }
    for (const mesh of [crop, spark]) mesh.instanceMatrix.needsUpdate = true;
  };
}
