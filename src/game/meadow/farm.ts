import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A small gambrel barn, grain silo and rolled hay, baked into one draw.
export function createFarm(): T.Group {
  const pieces: T.BufferGeometry[] = [];
  const wood = 0x66402e,
    cocoa = 0x4b3028,
    chestnut = 0xa56946;
  function add(g: T.BufferGeometry, tint: number, x = 0, y = 0, z = 0) {
    const rgb = new T.Color(tint);
    const p = g.attributes.position;
    const colors = new T.BufferAttribute(new Float32Array(p.count * 3), 3);
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) + y;
      const brightness = 0.73 + Math.min(1, Math.max(0, h * 2.75)) * 0.27;
      colors.setXYZ(i, rgb.r * brightness, rgb.g * brightness, rgb.b * (0.14 + 0.86 * brightness));
    }
    g.setAttribute('color', colors);
    g.deleteAttribute('uv');
    g.translate(x, y, z);
    pieces.push(g.index ? g.toNonIndexed() : g);
  }

  function timber(color: number, w: number, h: number, d: number, x: number, y: number, z: number, angle = 0) {
    add(new T.BoxGeometry(w, h, d).rotateZ(angle), color, x, y, z);
  }

  function panel(shape: T.Shape, color: number, depth: number, z: number, bevel = 0.016) {
    const g = new T.ExtrudeGeometry(shape, {
      depth,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      curveSegments: 6,
    });
    add(g, color, 0, 0, z);
  }

  // Two slopes blend into one soft fold. The dark underside reads from above.
  function ridge(s: T.Shape, inset: number, reverse: boolean) {
    const side = reverse ? -1 : 1;
    s.lineTo(side * (-0.82 + inset), 0.77)
      .lineTo(side * (-0.596 + inset * 0.75), 1.3 - inset * 0.58)
      .quadraticCurveTo(side * (-0.54 + inset * 0.67), 1.405 - inset * 0.78, side * -0.432, 1.45 - inset)
      .lineTo(side * -0.092, 1.595 - inset)
      .quadraticCurveTo(0, 1.634 - inset, side * 0.092, 1.595 - inset)
      .lineTo(side * 0.432, 1.45 - inset)
      .quadraticCurveTo(
        side * (0.54 - inset * 0.67),
        1.405 - inset * 0.78,
        side * (0.596 - inset * 0.75),
        1.3 - inset * 0.58,
      )
      .lineTo(side * (0.82 - inset), 0.77);
  }
  const plaster = new T.Shape().moveTo(-0.697, 0.025);
  ridge(plaster, 0.112, false);
  plaster.lineTo(0.697, 0.025).closePath();
  panel(plaster, 0xffefd4, 1.25, -0.625, 0.028);

  const roof = new T.Shape().moveTo(-0.82, 0.77);
  ridge(roof, 0, false);
  ridge(roof, 0.135, true);
  roof.closePath();
  panel(roof, chestnut, 1.44, -0.73, 0.039);
  panel(roof, 0x764530, 0.039, 0.742, 0.021);
  for (const side of [-1, 1]) {
    timber(wood, 0.096, 0.82, 0.093, 0.629 * side, 0.41, 0.646);
    timber(0xae7451, 0.12, 0.115, 1.32, 0.677 * side, 0.075, 0);
    timber(wood, 0.1, 0.072, 1.43, side * 0.75, 0.745, 0);
  }
  timber(0xa66946, 1.38, 0.106, 0.076, 0, 0.056, 0.66);
  timber(0xad7756, 1.32, 0.063, 0.075, 0, 0.879, 0.656);

  function arch(radius: number, bottom: number, spring: number, color: number, z: number) {
    const s = new T.Shape().moveTo(-radius, bottom);
    s.lineTo(-radius, spring).absarc(0, spring, radius, Math.PI, 0, true).lineTo(radius, bottom).closePath();
    panel(s, color, 0.05, z);
  }
  arch(0.414, 0.014, 0.442, cocoa, 0.679);
  arch(0.338, 0.014, 0.442, 0x774632, 0.73);
  for (let i = -2; i <= 2; i++) {
    const h = 0.42 + Math.sqrt(0.338 ** 2 - (i * 0.111) ** 2);
    timber(cocoa, i === 0 ? 0.034 : 0.012, h, 0.014, i * 0.111, h / 2, 0.797);
  }
  for (const side of [-1, 1]) {
    timber(0xb87e53, 0.427, 0.048, 0.033, side * 0.171, 0.293, 0.813, side * 0.9);
    timber(0xb87e53, 0.32, 0.048, 0.033, side * 0.176, 0.495, 0.813);
    add(new T.SphereGeometry(0.029, 8, 6), 0xf1b95d, side * 0.059, 0.406, 0.858);
  }
  arch(0.19, 0.996, 1.142, wood, 0.655);
  arch(0.136, 1.042, 1.142, 0xffcc72, 0.705);
  timber(wood, 0.032, 0.238, 0.044, 0, 1.154, 0.766);
  timber(wood, 0.29, 0.03, 0.044, 0, 1.144, 0.767);
  timber(0x915336, 0.435, 0.056, 0.16, 0, 0.995, 0.716);

  // A short gallery links the round silo to the back of the barn.
  timber(0xe4c59d, 0.547, 0.55, 0.48, 0.854, 0.275, -0.315);
  timber(wood, 0.547, 0.085, 0.54, 0.854, 0.554, -0.315);
  function silo(g: T.BufferGeometry, color: number, y: number) {
    add(g, color, 1.109, y, -0.424);
  }
  silo(new T.CylinderGeometry(0.352, 0.374, 1.301, 24), 0xffe9c5, 0.65);
  for (const y of [0.102, 0.684, 1.257]) {
    const r = 0.39 - 0.017 * y;
    silo(new T.CylinderGeometry(r, r, 0.05, 24), 0xb58661, y);
  }
  silo(new T.CylinderGeometry(0.414, 0.406, 0.083, 24), wood, 1.32);
  silo(new T.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.413, 0.343, 0.413), 0xb37451, 1.355);
  silo(new T.CylinderGeometry(0.067, 0.078, 0.065, 16), wood, 1.711);
  silo(new T.ConeGeometry(0.118, 0.069, 16), chestnut, 1.778);
  for (const x of [1.026, 1.113, 1.2]) timber(wood, 0.05, 0.146, 0.032, x, 1.064, -0.066);

  function hay(x: number, y: number, z: number, yaw: number) {
    const bales = [
      [0.19, 0.474, 0, 0xffcf6e],
      [0.195, 0.031, -0.145, 0xbc803e],
      [0.195, 0.031, 0.145, 0xbc803e],
      [0.122, 0.014, 0.24, 0xe7a144],
      [0.089, 0.019, 0.244, 0xffcb66],
      [0.038, 0.023, 0.248, 0xc88739],
    ];
    for (const [r, length, offset, color] of bales) {
      const g = new T.CylinderGeometry(r, r, length, 16);
      add(
        g
          .rotateX(Math.PI / 2)
          .translate(0, 0, offset)
          .rotateY(yaw),
        color,
        x,
        y,
        z,
      );
    }
  }
  hay(-1.28, 0.19, 0.38, -0.59);
  hay(-0.94, 0.19, 0.56, -0.59);
  hay(-1.112, 0.52, 0.452, -0.54);
  hay(1.046, 0.19, 0.49, 0.93);

  const root = new T.Group();
  const geometry = mergeGeometries(pieces);
  // Open up the façade a little for the elevated camera.
  geometry.applyMatrix4(new T.Matrix4().makeShear(0, 0, 0, -0.14, 0, 0));
  const farm = new T.Mesh(geometry, new T.MeshLambertMaterial({ vertexColors: true }));
  farm.castShadow = farm.receiveShadow = true;
  root.add(farm);
  return root;
}
