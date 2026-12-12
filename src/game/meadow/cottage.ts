import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = [number, number, number];
type Profile = Array<[radius: number, height: number, color: number]>;
const tau = Math.PI * 2;
const timber = 0x6b4834;

function cutout(g: THREE.BufferGeometry, color: number, at: Point = [0, 0, 0]) {
  const rgb = new THREE.Color(color);
  const values = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < values.length; i += 3) rgb.toArray(values, i);
  g.setAttribute('color', new THREE.BufferAttribute(values, 3));
  g.deleteAttribute('uv');
  g.translate(...at);
  return g.index ? g.toNonIndexed() : g;
}

function oval(color: number, at: Point, size: Point) {
  return cutout(new THREE.SphereGeometry(1, 12, 8).scale(...size), color, at);
}

// Round plaster walls and the soft layers of the thatch share an axis.
// A shallow lean keeps the front of the cottage visible from above.
function turn(profile: Profile, fringe = 0, twist = 0) {
  const segments = fringe ? 96 : 40;
  const shell = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(r, h)),
    segments,
  );
  const p = shell.attributes.position;
  const colors = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  const tints = profile.map(([, , color]) => new THREE.Color(color));
  for (let i = 0; i < p.count; ++i) {
    const row = i % profile.length;
    const a = (tau * Math.floor(i / profile.length)) / segments;
    const [radius, y] = profile[row];
    const wave = Math.sin(3 * a + twist) + 0.62 * Math.sin(5 * a);
    const tuft = Math.cos(fringe * a + twist + 0.6 * wave);
    const r = radius * (1 + 0.009 * wave + (fringe ? 0.012 * tuft : 0));
    const h = y + (fringe ? r * (0.019 * wave - 0.014 * tuft) : 0);
    p.setXYZ(i, r * Math.sin(a), h, r * Math.cos(a) + 0.095 - h * 0.224);
    const c = tints[row];
    const light = fringe ? 0.99 + 0.042 * tuft : 1;
    colors.setXYZ(i, c.r * light, c.g * light, c.b * light);
  }
  shell.setAttribute('color', colors);
  shell.deleteAttribute('uv');
  shell.computeVertexNormals();
  const n = shell.attributes.normal;
  // A lathe duplicates the meridian. Match its normals after shaping the roof.
  for (let row = 0; row < profile.length; ++row) {
    const end = row + segments * profile.length;
    const normal = new THREE.Vector3().fromBufferAttribute(n, row);
    normal.add(new THREE.Vector3().fromBufferAttribute(n, end)).normalize();
    for (const i of [row, end]) n.setXYZ(i, normal.x, normal.y, normal.z);
    if (profile[row][0] === 0) {
      const y = row > 0 ? 1 : -1;
      for (let i = row; i < p.count; i += profile.length) {
        n.setXYZ(i, 0, y, 0);
        const c = tints[row];
        colors.setXYZ(i, c.r, c.g, c.b);
      }
    }
  }
  if (!fringe) return shell.toNonIndexed();

  // Short paper slivers pick out loose straws on the curved eaves.
  const pieces = [shell.toNonIndexed()];
  for (let j = 0; j < 13; ++j) {
    const column = Math.floor((j * 7.4 + 2.2 * Math.sin(j * 22.9 + twist) + 11 * twist + segments) % segments);
    for (let k = 0; k < (j % 3 ? 1 : 2); ++k) {
      const index = (column + k) * profile.length + profile.length - 5;
      const start = new THREE.Vector3().fromBufferAttribute(p, index);
      const end = new THREE.Vector3().fromBufferAttribute(p, index + 1);
      const normal = new THREE.Vector3().fromBufferAttribute(n, index);
      const along = end.clone().sub(start).normalize();
      const side = normal.cross(along).normalize();
      const center = start.lerp(end, k === 0 ? 0.58 : 0.33);
      const streak = new THREE.SphereGeometry(1, 7, 5).scale(0.015, 0.009, k ? 0.046 : 0.077);
      streak.applyMatrix4(new THREE.Matrix4().makeBasis(side, along.clone().cross(side), along));
      pieces.push(cutout(streak, j % 2 ? 0xfce2a2 : 0xd3944d, center.toArray()));
    }
  }
  return mergeGeometries(pieces);
}

function roundHouse() {
  return [
    turn([
      [1.05, 0, 0xa77856],
      [1.1, 0.055, 0xaa7d60],
      [1.1, 0.13, 0xbb9771],
      [1.08, 0.16, 0xb79070],
      [1.07, 0.16, 0xe3d4bb],
      [1.06, 0.27, 0xffefd6],
      [1.04, 0.67, 0xfff4df],
      [1.018, 1.11, 0xe4cbaa],
      [1.01, 1.37, 0xbf9669],
    ]),
    turn(
      [
        [0, 1.19, timber],
        [1.07, 1.16, timber],
        [1.29, 1.17, 0x9f6637],
        [1.37, 1.202, 0xaf743a],
        [1.401, 1.26, 0xd79a4d],
        [1.393, 1.333, 0xe8b458],
        [1.338, 1.43, 0xeabe6d],
        [1.236, 1.56, 0xe9ba65],
        [1.09, 1.697, 0xc28645],
        [0.18, 2.04, 0xc68b49],
      ],
      16,
    ),
    turn(
      [
        [0.93, 1.55, 0xa76a35],
        [1.177, 1.583, 0xb87a3e],
        [1.222, 1.609, 0xd49647],
        [1.223, 1.665, 0xe7af55],
        [1.134, 1.771, 0xecc172],
        [0.98, 1.894, 0xedbf70],
        [0.82, 1.993, 0xecc075],
        [0.62, 2.105, 0xb47a44],
        [0.01, 2.11, 0xb47a44],
      ],
      12,
      1.6,
    ),
    turn(
      [
        [0.512, 2, 0xb47a44],
        [0.77, 2.011, 0xcf9048],
        [0.764, 2.066, 0xe6ae5d],
        [0.629, 2.146, 0xf2c881],
        [0.45, 2.222, 0xf1c87d],
        [0.22, 2.275, 0xf2ce84],
        [0, 2.29, 0xf2ce84],
      ],
      9,
      3.3,
    ),
  ];
}

function door() {
  function arch(r: number, depth: number, front: number, color: number) {
    const s = new THREE.Shape();
    s.moveTo(-r, 0);
    s.lineTo(-r, 0.625);
    s.absarc(0, 0.625, r, Math.PI, 0, true);
    s.lineTo(r, 0);
    s.closePath();
    return cutout(
      new THREE.ExtrudeGeometry(s, {
        depth,
        bevelSegments: 2,
        bevelThickness: 0.018,
        bevelSize: 0.021,
        curveSegments: 12,
      }),
      color,
      [0, 0, front - depth],
    );
  }
  const parts = [
    arch(0.378, 0.43, 0, 0x986e51),
    arch(0.325, 0.04, 0.027, 0x503023),
    arch(0.29, 0.033, 0.046, 0xb3774b),
    oval(0x5c3b29, [0.2, 0.393, 0.068], [0.067, 0.097, 0.019]),
    oval(0xf9cc69, [0.198, 0.407, 0.103], [0.052, 0.052, 0.052]),
  ];
  for (const x of [-0.19, -0.063, 0.063, 0.19]) {
    const height = 0.625 + Math.sqrt(0.3 * 0.3 - x * x);
    parts.push(cutout(new THREE.BoxGeometry(0.012, height, 0.008), timber, [x, height / 2, 0.066]));
  }
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.105);
  heart.bezierCurveTo(-0.375, 0.115, -0.081, 0.232, 0, 0.101);
  heart.bezierCurveTo(0.081, 0.232, 0.375, 0.115, 0, -0.105);
  const inset = new THREE.ExtrudeGeometry(heart, {
    depth: 0.024,
    curveSegments: 10,
    bevelThickness: 0.009,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  parts.push(cutout(inset.clone().scale(1.1, 1.1, 1), 0x472d25, [0, 0.638, 0.067]));
  parts.push(cutout(inset, 0xd7433e, [0, 0.638, 0.094]));
  return mergeGeometries(parts).rotateX(-0.132).translate(0, 0.066, 1.271);
}

function windowFrame(angle: number) {
  const pieces = [
    cutout(new THREE.CylinderGeometry(0.253, 0.252, 0.205, 24).rotateX(Math.PI / 2), timber, [0, 0, -0.102]),
    cutout(new THREE.TorusGeometry(0.226, 0.046, 9, 26), 0x9a6949),
    oval(0x91613e, [0, 0, 0.047], [0.202, 0.023, 0.019]),
    oval(0x91613e, [0, 0, 0.047], [0.023, 0.202, 0.019]),
  ];
  const position = (g: THREE.BufferGeometry) =>
    g.rotateX(-0.276).translate(0, 0.673, 1.115).rotateY(angle).translate(0, 0, -0.054);
  return {
    frame: position(mergeGeometries(pieces)),
    pane: position(oval(0xffdf97, [0, 0, 0.015], [0.19, 0.19, 0.027])),
  };
}

export function createCottage() {
  const root = new THREE.Group();
  const chimney = new THREE.Vector3(0.779, 2.335, -0.523);
  const pipe = mergeGeometries([
    cutout(new THREE.CylinderGeometry(0.14, 0.176, 0.65, 18), 0x835843, [0, -0.353, 0]),
    cutout(new THREE.CylinderGeometry(0.185, 0.189, 0.122, 18), 0x734832, [0, -0.067, 0]),
    cutout(new THREE.TorusGeometry(0.147, 0.042, 8, 18).rotateX(Math.PI / 2), 0xab7761),
    cutout(new THREE.CircleGeometry(0.127, 18).rotateX(-Math.PI / 2), 0x483129),
  ])
    .rotateZ(-0.095)
    .translate(chimney.x, chimney.y, chimney.z);

  const windows = [windowFrame(-0.94), windowFrame(0.94)];
  const house = new THREE.Mesh(
    mergeGeometries([
      ...roundHouse(),
      door(),
      ...windows.map((w) => w.frame),
      pipe,
      oval(0xbe906a, [0, 0.047, 1.297], [0.485, 0.097, 0.283]),
    ]),
    new THREE.MeshLambertMaterial({ vertexColors: true }),
  );
  house.castShadow = house.receiveShadow = true;
  const panes = new THREE.Mesh(
    mergeGeometries(windows.map((w) => w.pane)),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  );
  root.add(house, panes);

  const puff = mergeGeometries([
    oval(0xfffcf0, [0, 0, 0], [0.155, 0.153, 0.134]),
    oval(0xfffcf0, [-0.091, -0.003, 0], [0.113, 0.102, 0.115]),
    oval(0xfffcf0, [0.102, 0.017, 0.047], [0.119, 0.113, 0.107]),
  ]);
  const smoke = Array.from({ length: 3 }, () => {
    const cloud = new THREE.Mesh(
      puff,
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      }),
    );
    root.add(cloud);
    return cloud;
  });

  function update(time: number) {
    smoke.forEach((cloud, i) => {
      const age = (time / 3.5 + i / smoke.length) % 1;
      cloud.position.copy(chimney);
      cloud.position.x += 0.819 * age * age + 0.061 * Math.sin(age * tau + time * 1.4);
      cloud.position.y += 0.069 + 1.035 * age;
      cloud.position.z -= 0.16 * age;
      cloud.scale.setScalar(0.28 + 0.96 * age);
      cloud.material.opacity = Math.sin(age * Math.PI) * 0.624;
    });
  }
  update(0);
  return { root, update };
}
