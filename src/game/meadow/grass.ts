import * as T from 'three';
import { noise, randomSequence } from './shapes';
import type { Board, View } from './layout';

export type Shade = [x: number, z: number, radiusX: number, radiusZ: number, opacity: number];

// Each channel of the field mask has a different purpose: exposed paper,
// grass coverage, mown paths and occlusion. The same mask governs the actual
// geometry placement. Terrain never participates in collision detection.
function fieldMask(view: View, board: Board, shadows: Shade[], seed: number) {
  const { back, front, left, span, depth, cx } = view;
  const res = Math.min(38, Math.max(6, Math.floor(1024 / Math.max(span, depth))));
  const w = Math.ceil((span + 2) * res),
    h = Math.ceil((depth + 2) * res);
  const pixels = new Uint8Array(w * h * 4);
  const rand = randomSequence(seed);
  const x0 = left - 1,
    z0 = back - 1;
  const edge = (x: number, z: number) => {
    const u = Math.abs(((x - cx) * 2) / span),
      v = Math.abs(((z - (front + back) * 0.5) * 2) / depth);
    const exposed = Math.max((u - 0.993) * span, (v - 0.993) * depth) * 0.5;
    const rough =
      0.055 * Math.sin(x * 7.5 - z * 3.2) + 0.06 * Math.cos(x * 4.4 + z * 6.6) + 0.02 * Math.sin(x * 17.2 + z * 15.5);
    const profile = Math.pow(u ** 4 + v ** 4, 0.25);
    const shore = (profile - 0.815) * Math.min(span, depth) * 0.5;
    const clumps =
      0.32 * Math.cos(x * 1.8 + z * 0.9) + 0.19 * Math.sin(x * 2.9 - z * 2.7) + 0.18 * Math.cos(x * 0.46 - z * 2.4);
    return [exposed + rough, shore + clumps + rough];
  };
  const byte = (val: number) => Math.max(0, Math.min(255, Math.round(val * 255)));
  for (let j = 0; j < h; j++) {
    const z = z0 + (j + 0.5) / res;
    for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) / res;
      const [soil, grass] = edge(x, z);
      const k = 4 * (i + j * w);
      const u = Math.round(x),
        v = Math.round(z),
        kind = board.kind(u, v);
      const path = kind === 'path';
      const fringe = (rand() - 0.5) * 0.59;
      pixels[k] = byte(0.57 - soil * 3.1 + fringe * 2.1);
      pixels[k + 1] = kind !== 'grass' ? 255 : byte(0.51 - grass * 2.65 + fringe * 1.9);
      if (path) {
        const dx = Math.abs(x - u),
          dz = Math.abs(z - v);
        const cut = Math.hypot(Math.max(0, dx - 0.34), Math.max(0, dz - 0.34));
        pixels[k + 2] = byte(0.7 + (0.137 - cut) * 7 + fringe * 0.92);
        // Cut through the trail under each raised soil rim to expose the bowl.
        if (dx * dx + dz * dz < 0.23 ** 2 && board.planted(u, v)) pixels[k] = 0;
      }
      pixels[k + 3] = 255;
    }
  }
  for (const [x, z, rx, rz, strength] of shadows) {
    const u = (x - x0) * res,
      v = (z - z0) * res;
    for (let j = Math.max(0, Math.floor(v - rz * res)); j < Math.min(h, v + rz * res); j++)
      for (let i = Math.max(0, Math.floor(u - rx * res)); i < Math.min(w, u + rx * res); i++) {
        const r = ((i - u) / (rx * res)) ** 2 + ((j - v) / (rz * res)) ** 2;
        if (r < 1) pixels[4 * (i + w * j) + 3] *= 1 - strength * (1 - r) ** 2;
      }
  }
  const map = new T.DataTexture(pixels, w, h);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return {
    map,
    x0,
    z0,
    w: w / res,
    h: h / res,
    pixels,
    at: (x: number, z: number) => 4 * (Math.floor((x - x0) * res) + w * Math.floor((z - z0) * res)),
  };
}

const dye = `
  ${noise}
  varying vec3 vDye;
  varying vec2 vGround;
  uniform vec4 pasture;
  uniform float uTime;
  float cloud(vec2 p){
    vec2 d=(p-pasture.xy)/pasture.zw;
    vec2 q=vec2(d.x*1.63,d.y*2.35);
    q+=vec2(.53-.31*sin(.082*uTime),-.86+.16*sin(.11*uTime));
    float shade=length(q)+.11*sin(q.x*5.3+q.y*3.3)+.07*sin(q.x*9.8-q.y*2.);
    return 1.-smoothstep(.73,.94,shade);
  }
  vec3 green(vec2 p,float tip,float seed,float ao) {
    float n=valueNoise(p*.29)+.31*valueNoise(p*1.44)+.09*valueNoise(p*5.3);
    float pools=clamp(n*.96-.19+.23*seed,0.,1.);
    vec3 c=mix(vec3(.031,.49,.037),vec3(.486,.939,.078),pools);
    c=mix(c,mix(vec3(.009,.112,.054),vec3(.036,.198,.084),pools),cloud(p));
    c*=mix(.77,1.15,tip)*(.81+.36*seed);
    return c*mix(vec3(.123,.18,.46),vec3(1.),ao);
  }
`;

export function createGrass(parent: T.Group, view: View, board: Board, shadows: Shade[], seed: number) {
  const { map, x0, z0, w, h, pixels, at } = fieldMask(view, board, shadows, seed);
  const clock = { value: 0 };
  const pasture = { value: new T.Vector4(view.cx, view.back + view.depth * 0.5, view.span, view.depth) };
  function material(blade: boolean) {
    const mat = new T.MeshLambertMaterial({ side: blade ? T.DoubleSide : T.FrontSide });
    if (!blade) mat.map = map;
    mat.customProgramCacheKey = () => 'pasture' + blade;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = clock;
      shader.uniforms.pasture = pasture;
      shader.vertexShader =
        dye +
        (blade ? 'attribute vec4 tuft; attribute vec2 lean;\n' : '') +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          blade
            ? `
          vec2 p=tuft.xy;
          float t=position.y;
          float phase=1.2*p.x+2.5*p.y;
          float breeze=.17*sin(phase+1.87*uTime)+.14*sin(phase*2.4+uTime*2.2);
          vec3 transformed=vec3(p.x+tuft.z*(position.x+t*t*(lean.x+breeze)),
                              -.034+t*tuft.z,p.y+tuft.z*t*t*lean.y);
          vDye=green(p,t,fract(tuft.z*543.7),tuft.w);
        `
            : `
          vec3 transformed=position;
          vGround=position.xz;
        `,
        );
      shader.fragmentShader =
        dye +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            blade
              ? 'diffuseColor.rgb=vDye;'
              : `
          vec4 mask=texture2D(map,vMapUv);
          vec2 p=vGround;
          float dotNoise=hash2(floor(p*47.7));
          float brush=valueNoise(p*vec2(10.,17.))*.45+valueNoise(p*39.)*.35+.20*dotNoise;
          if (mask.r<.996 && (mask.r<.01 || mask.r+(brush-.5)*1.52<.48)) discard;
          float grass=smoothstep(.34,.69,mask.g+(brush-.5)*1.76);
          float shade=cloud(p);
          float clay=valueNoise(p*1.9)*.52+brush*.64;
          vec3 dirt=mix(vec3(.325,.172,.085),vec3(.615,.36,.154),clay);
          dirt*=mix(vec3(.22,.17,.35),vec3(1.),mask.a)*(1.-shade*.41);
          if(dotNoise>.992)dirt*=1.82;
          vec3 meadow=green(p,.43,brush,mask.a);
          if(dotNoise>.976 && mask.g<.5) dirt=mix(dirt,meadow,.58);
          float wear=valueNoise(p*1.83)*.42+brush*.44+hash2(floor(p+.5))*.14;
          vec3 trail=mix(vec3(.586,.589,.158),vec3(.995,.962,.442),wear);
          trail*=mix(vec3(1.),vec3(.31,.514,.53),shade);
          trail*=.58+.42*mask.a;
          float cut=.89*smoothstep(.12,.96,mask.b+(brush-.5)*.24);
          diffuseColor.rgb=mix(mix(dirt,meadow,grass),trail,cut);
        `,
          )
          .replace(
            '#include <normal_fragment_begin>',
            '#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));',
          );
    };
    return mat;
  }

  const surface = new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2).translate(x0 + w / 2, -0.035, z0 + h / 2);
  // In ground coordinates +Z runs down the page.
  const uv = surface.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  const field = new T.Mesh(surface, material(false));
  field.receiveShadow = true;
  parent.add(field);

  const rng = randomSequence(seed + 1);
  const tufts: number[] = [],
    lean: number[] = [];
  const compact = matchMedia('(pointer:coarse)').matches || view.pixels < 36;
  const count = Math.min(compact ? 80000 : 162000, Math.ceil(view.span * view.depth * view.pixels ** 2 * 0.17));
  for (let i = 0; i < count; i++) {
    const x = view.left + rng() * view.span,
      z = view.back + view.depth * rng();
    const k = at(x, z);
    if (pixels[k] < 168 || pixels[k + 1] < rng() * 245 + 4 || pixels[k + 2] > 135) continue;
    const wave = 0.5 + 0.24 * Math.cos(5.4 * x + 3.3 * z) + 0.25 * Math.sin(x * 2.3 - z * 3.4);
    const height = (0.047 + 0.077 * rng() + 0.049 * wave) * (1 - pixels[k + 2] / 260);
    tufts.push(x, z, height, pixels[k + 3] / 255);
    lean.push(-0.35 + wave * 0.53 + 0.83 * (rng() - 0.5), -0.05 + 0.92 * (rng() - 0.5));
  }
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-0.126, 0, 0, 0.126, 0, 0, 0, 1, 0], 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  geometry.setAttribute('tuft', new T.InstancedBufferAttribute(new Float32Array(tufts), 4));
  geometry.setAttribute('lean', new T.InstancedBufferAttribute(new Float32Array(lean), 2));
  geometry.instanceCount = tufts.length / 4;
  const blades = new T.Mesh(geometry, material(true));
  blades.frustumCulled = false;
  blades.receiveShadow = true;
  parent.add(blades);
  return (seconds: number) => {
    clock.value = seconds;
  };
}
