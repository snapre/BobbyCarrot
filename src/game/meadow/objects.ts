import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameState } from '../types';
import { Shapes, tau } from './shapes';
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
        vec4 p = vec4(position,1.);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix*modelViewMatrix*p;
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
  const carrots = state.entities.filter((e) => e.kind === 'carrot' && !e.dead);
  const crop = new T.InstancedMesh(carrotGeometry(), new T.MeshLambertMaterial({ vertexColors: true }), carrots.length);
  crop.castShadow = true;
  crop.frustumCulled = false;
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    shadowStamp(),
    carrots.length + 1,
  );
  shadows.frustumCulled = false;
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
  parent.add(shadows, crop, spark);
  const pop = new Map<number, number>();
  const pose = new T.Object3D();
  function shadow(index: number, x: number, y: number, z: number, r: number) {
    pose.position.set(x, y + 0.016, z);
    pose.rotation.set(0, 0, 0);
    pose.scale.set(r, 1, 0.79 * r);
    pose.updateMatrix();
    shadows.setMatrixAt(index, pose.matrix);
  }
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
    shadow(0, px, lift, pz, 1.05);
    crop.count = spark.count = 0;
    shadows.count = 1;
    for (const e of carrots) {
      const x = Math.round(e.pos.x / state.tileSize),
        z = Math.round(e.pos.y / state.tileSize);
      if (e.dead) {
        if (!pop.has(e.id)) pop.set(e.id, time);
        const t = (time - pop.get(e.id)!) / 0.52;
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
      const cycle = time * 2.76 + x * 0.83 + z * 0.6;
      shadow(shadows.count++, x, 0.002, z + 0.042, 0.836);
      pose.position.set(x, 0.387 + 0.031 * Math.sin(cycle), z + 0.224);
      pose.rotation.set(-0.85, 0.08, -0.554 + 0.06 * Math.cos(cycle));
      pose.scale.setScalar(1.056);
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
    for (const mesh of [crop, shadows, spark]) mesh.instanceMatrix.needsUpdate = true;
  };
}
