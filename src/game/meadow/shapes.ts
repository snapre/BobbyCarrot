import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type Point = [number, number, number];
export const tau = Math.PI * 2;
export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export const noise = `
  float hash2(vec2 p) {
    vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
  }
  float valueNoise(vec2 p) {
    vec2 f = fract(p), i = floor(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),
               mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);
  }
`;

type Form = 'ball' | 'bud' | 'puff' | 'beam' | 'bark' | 'ring' | 'post';
function geometry(form: Form) {
  switch (form) {
    case 'beam':
    case 'post':
      return new RoundedBoxGeometry(1, 1, 1, 2, 0.115);
    case 'bark':
      return new T.CylinderGeometry(0.75, 1.05, 1, 14);
    case 'ring':
      return new T.TorusGeometry(1, 0.15, 9, 28);
    case 'bud':
      return new T.SphereGeometry(1, 6, 4);
    default:
      return new T.SphereGeometry(1, 16, 11);
  }
}

// Broad, curved brush marks follow each crown or plank in its own local space.
function painted(form: Form) {
  const mat = new T.MeshLambertMaterial();
  const detail = {
    puff: `
      vec2 p = vec2(vForm.x + .32*vForm.z + .15*sin(4.*vForm.y + vForm.z), vForm.y + .75*vForm.z);
      float brush = valueNoise(p * vec2(9.,2.))*.74 + valueNoise(p * vec2(31.,6.))*.26;
      diffuseColor.rgb *= mix(vec3(.29,.52,.97),vec3(1.12,1.10,.93),smoothstep(-.23,.81,vForm.y));
      diffuseColor.rgb *= .9+.19*brush+.03*hash2(gl_FragCoord.xy);
    `,
    wood: `
      vec2 p = vForm.xz + .03*sin(5.*vForm.y+vForm.zx*6.);
      float rings = valueNoise(28.*p)*.3+valueNoise(9.*p)*.7;
      diffuseColor.rgb *= .78 + .4*rings;
    `,
  };
  const stroke = form === 'puff' ? detail.puff : ['bark', 'post', 'beam'].includes(form) ? detail.wood : '';
  if (!stroke) return mat;
  mat.customProgramCacheKey = () => form;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vForm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvForm = ' + (form === 'beam' ? 'position.yxz;' : 'position;'),
      );
    shader.fragmentShader =
      'varying vec3 vForm;\n' +
      noise +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + stroke);
  };
  return mat;
}

// Instances are batched by geometry, including thousands of individual petals.
export class Shapes {
  private groups = new Map<Form, { transform: T.Matrix4; tint: T.Color }[]>();

  add(form: Form, color: T.ColorRepresentation, pos: Point, size: Point, rot: Point = [0, 0, 0]) {
    let batch = this.groups.get(form);
    if (!batch) this.groups.set(form, (batch = []));
    const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot, 'YXZ'));
    matrix.scale(new T.Vector3(...size)).setPosition(...pos);
    batch.push({ transform: matrix, tint: new T.Color(color) });
  }

  finish(parent: T.Object3D) {
    for (const [form, batch] of this.groups) {
      const mesh = new T.InstancedMesh(geometry(form), painted(form), batch.length);
      batch.forEach(({ transform, tint }, i) => {
        mesh.setMatrixAt(i, transform);
        mesh.setColorAt(i, tint);
      });
      mesh.castShadow = form !== 'bud';
      mesh.receiveShadow = true;
      parent.add(mesh);
    }
    this.groups.clear();
  }
}

export function disposeTree(root: T.Object3D) {
  const memory = new Set<T.BufferGeometry | T.Material | T.Texture | T.InstancedMesh>();
  root.traverse((object) => {
    if (object instanceof T.InstancedMesh) memory.add(object);
    if (!(object instanceof T.Mesh)) return;
    memory.add(object.geometry);
    const materials: T.Material[] = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of materials) {
      memory.add(mat);
      if ('map' in mat && mat.map instanceof T.Texture) memory.add(mat.map);
    }
  });
  for (const resource of memory) resource.dispose();
  root.clear();
}
