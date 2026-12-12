import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameState } from '../types';

type Point = [number, number, number];
const cream = 0xfff9ee;
const cocoa = 0x392332;
const red = 0xdc3c60;
const heading = { left: -1.24, right: 1.24, down: 0, up: Math.PI };

// Bake a little warm reflected light into the low side of each piece.
function tinted(geometry: THREE.BufferGeometry, color: number) {
  const base = new THREE.Color(color);
  const points = geometry.getAttribute('position');
  const colors = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
  for (let i = 0; i < points.count; ++i) {
    const shade = Math.max(0, -points.getY(i));
    colors.setXYZ(i, base.r * (1 - 0.12 * shade), base.g * (1 - 0.23 * shade), base.b * (1 - 0.22 * shade));
  }
  return geometry.setAttribute('color', colors);
}

function oval(color: number, position: Point, size: Point, rotation: Point = [0, 0, 0], taper = 0) {
  const segments = Math.max(...size) > 0.2 ? 24 : 14;
  const g = new THREE.SphereGeometry(1, segments, segments * 0.75);
  if (taper) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; ++i) {
      const width = 1 - taper * p.getY(i);
      p.setXYZ(i, p.getX(i) * width, p.getY(i), p.getZ(i) * width);
    }
    g.computeVertexNormals();
  }
  return tinted(g, color)
    .scale(...size)
    .rotateZ(rotation[2])
    .rotateX(rotation[0])
    .rotateY(rotation[1])
    .translate(...position);
}

export function createRabbit() {
  const root = new THREE.Group();
  const pose = new THREE.Group();
  root.add(pose);
  const felt = new THREE.MeshLambertMaterial({ vertexColors: true });

  // Each pivot owns one mesh, including all the markings attached to that limb.
  function part(parent: THREE.Object3D, pivot: Point, ...pieces: THREE.BufferGeometry[]) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), felt);
    mesh.position.set(...pivot);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  part(
    pose,
    [0, 0, 0],
    oval(cream, [0, 0.31, -0.038], [0.277, 0.282, 0.246], [0.13, 0, 0], 0.17),
    oval(cream, [0, 0.249, -0.3], [0.126, 0.126, 0.119]),
    oval(0xae274b, [0, 0.346, 0.016], [0.314, 0.101, 0.332], [0.15, 0, 0.08]),
    oval(red, [0, 0.379, 0.012], [0.321, 0.106, 0.349], [0.11, 0, -0.1]),
    oval(red, [-0.273, 0.351, 0.107], [0.097, 0.099, 0.091]),
    oval(0xffbd2b, [-0.266, 0.354, 0.196], [0.046, 0.046, 0.035]),
  );
  const ribbon = part(
    pose,
    [-0.278, 0.334, 0.06],
    oval(0xbf3050, [-0.083, -0.091, -0.057], [0.072, 0.161, 0.045], [0.45, 0, -0.55], 0.21),
    oval(red, [-0.12, -0.045, -0.103], [0.083, 0.208, 0.049], [-0.3, -0.63, -1.25], 0.18),
  );

  const smile = new THREE.CatmullRomCurve3(
    [-2, -1, 0, 1, 2].map(
      (i) => new THREE.Vector3(i * 0.036, Math.abs(i) === 1 ? -0.108 : -0.084, 0.311 - Math.abs(i) * 0.004),
    ),
  );
  const head = part(
    pose,
    [0, 0.646, 0.042],
    oval(cream, [0, 0, 0], [0.378, 0.304, 0.309], [0, 0, 0], 0.14),
    oval(cream, [-0.047, 0.26, 0.124], [0.076, 0.103, 0.065], [-0.1, 0, 0.94], 0.22),
    oval(cream, [0.04, 0.25, 0.126], [0.063, 0.085, 0.06], [-0.1, 0, 0.71], 0.22),
    oval(0x713339, [0, -0.066, 0.312], [0.038, 0.026, 0.021], [0, 0, 0], -0.25),
    tinted(new THREE.TubeGeometry(smile, 20, 0.01, 7), cocoa),
    ...[-1, 1].map((s) =>
      oval(0xf58797, [s * 0.236, -0.079, 0.233], [0.069, 0.035, 0.023], [0.17, s * 0.58, s * 0.09]),
    ),
  );

  const shutEyes = part(
    head,
    [0, 0.012, 0],
    ...[-1, 1].map((side) => {
      const arc = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(side * 0.12, -0.017, 0.301),
        new THREE.Vector3(side * 0.167, 0.049, 0.295),
        new THREE.Vector3(side * 0.214, -0.017, 0.267),
      );
      return tinted(new THREE.TubeGeometry(arc, 10, 0.012, 7), cocoa);
    }),
  );
  shutEyes.visible = false;

  const sides = [-1, 1].map((side) => ({
    side,
    eye: part(
      head,
      [side * 0.167, 0.018, 0.272],
      oval(cocoa, [0, 0, 0], [0.047, 0.058, 0.032], [0, side * 0.4, 0]),
      oval(0xfffdfa, [side * 0.009 - 0.012, 0.022, 0.027], [0.014, 0.014, 0.008]),
    ),
    ear: part(
      head,
      [side * 0.143, 0.198, -0.043],
      oval(cream, [0, 0.213, 0], [0.112, 0.268, 0.083], [0, 0, 0], -0.13),
      oval(0xfea6ac, [0, 0.236, 0.049], [0.071, 0.198, 0.042], [0, 0, 0], -0.15),
    ),
    hand: part(
      pose,
      [side * 0.212, 0.288, 0.122],
      oval(cream, [0, -0.06, 0.041], [0.09, 0.119, 0.087], [-0.26, 0, side * 0.2]),
    ),
    foot: part(
      pose,
      [side * 0.148, 0.091, 0.006],
      oval(cream, [0, 0, 0.102], [0.124, 0.094, 0.179], [0, side * 0.135, 0]),
    ),
  }));

  let yaw: number | undefined;
  let lastHop = -1;
  function update(state: GameState, time: number, dt: number) {
    const { animation, player, tileSize, won } = state;
    const moving = animation.state === 'moving';
    const dead = animation.state === 'dead';
    const death = THREE.MathUtils.smoothstep(animation.deathElapsed ?? 0, 0, 0.68);
    const idle = animation.idleElapsed ?? 0;
    const looking = !moving && (won || dead || idle > 1.3);
    const target = looking ? 0 : heading[animation.direction];
    yaw ??= target;
    const delta = target - yaw;
    yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * (looking ? 6 : 22)));

    // One arc per traversed cell. This also stays in sync on a multi-cell conveyor.
    const distance = (player.pos.x + player.pos.y) / tileSize;
    const hop = moving ? Math.abs(Math.sin(distance * Math.PI)) : 0;
    const bounce = won ? Math.abs(Math.sin(time * 7)) : 0;
    const breathe = Math.sin(time * 3.7);
    if (moving) lastHop = time;
    const landing = !moving && !won && !dead ? Math.max(0, 1 - (time - lastHop) * 8) : 0;
    const stretch = 0.057 * hop - 0.092 * landing + 0.018 * breathe - 0.54 * death;
    pose.position.y = hop * 0.173 + bounce * 0.23 + Math.sin(death * Math.PI) * 0.315;
    pose.scale.set(1 - stretch * 0.32, 1 + stretch, 1 - stretch * 0.32);
    pose.rotation.set(0.11 * hop, yaw, (won ? 0.1 * breathe : 0) - 0.24 * death, 'YXZ');
    head.rotation.x = -0.31 - 0.345 * Math.cos(yaw) + 0.12 * hop - 0.028 * breathe;
    head.rotation.z = 0.06 * Math.sin(time * 2.1) + (looking ? 0.095 * Math.sin(time * 1.7) : 0);
    ribbon.rotation.x = -0.22 + 0.14 * Math.sin(time * 6) - 0.84 * hop;

    shutEyes.visible = dead || won;
    shutEyes.scale.y = dead ? -1 : 1;
    const blink = THREE.MathUtils.smoothstep(Math.abs((time % 3.68) - 2.9), 0, 0.105);
    for (const { side, eye, ear, hand, foot } of sides) {
      eye.visible = !shutEyes.visible;
      eye.scale.y = 0.14 + 0.86 * blink;
      const twitch = Math.max(0, Math.sin(time * 2.4 + side) - 0.8) * Math.sin(time * 18);
      ear.rotation.x = -0.38 * hop * Math.cos(yaw) + 0.21 * landing + 0.06 * Math.sin(time * 4 + side);
      ear.rotation.z = -side * (0.29 + side * 0.088 + twitch + 0.98 * death + 0.23 * bounce);
      hand.rotation.z = side * (0.19 + 0.68 * hop + 1.79 * bounce);
      foot.rotation.x = 0.83 * hop;
    }
  }

  return { root, update };
}
