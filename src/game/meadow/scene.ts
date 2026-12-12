import * as T from 'three';
import type { GameState } from '../types';
import { boardOf, framing } from './layout';
import { carrotGeometry, createActors } from './objects';
import { createGarden } from './garden';
import { disposeTree } from './shapes';

import { PaperFinish } from './paper';
export class MeadowScene {
  readonly icon: string;
  private readonly renderer: T.WebGLRenderer;
  private readonly world = new T.Scene();
  private readonly camera = new T.PerspectiveCamera(28, 1, 0.5, 480);
  private readonly finish = new PaperFinish();
  private readonly sun = new T.DirectionalLight(0xfff5de, 2.55);
  private readonly landscape = new T.Group();
  private readonly actors = new T.Group();
  private terrainTick?: (time: number) => void;
  private actorTick?: (time: number, dt: number) => void;
  private last = 0;
  private time = 0;
  private size = '';

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    // Draw the actual collectible once at icon size, also used for the favicon.
    const portrait = new T.Scene();
    const carrot = new T.Mesh(carrotGeometry(), new T.MeshLambertMaterial({ vertexColors: true }));
    carrot.rotation.z = -0.7;
    const light = new T.DirectionalLight(0xfff2ce, 2.5);
    light.position.set(-3, 6, 4);
    portrait.add(carrot, light, new T.HemisphereLight(0xffffff, 0xffdbaa, 1.9));
    const camera = new T.OrthographicCamera(-0.49, 0.49, 0.49, -0.49, 0.01, 4);
    camera.position.z = 2;
    this.renderer.setSize(128, 128, false);
    this.renderer.render(portrait, camera);
    this.icon = canvas.toDataURL();
    disposeTree(portrait);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.setClearColor(0xfffdf0);
    this.world.add(
      this.landscape,
      this.actors,
      this.sun,
      this.sun.target,
      new T.HemisphereLight(0xd3d8ff, 0xc1a6ca, 1.69),
    );
    this.sun.castShadow = true;
    const resolution = matchMedia('(pointer:coarse)').matches ? 1024 : 2048;
    this.sun.shadow.mapSize.set(resolution, resolution);
    this.sun.shadow.normalBias = 0.021;
    this.sun.shadow.bias = -0.00036;
    this.sun.shadow.radius = 5.4;
    this.sun.shadow.intensity = 0.96;
  }

  load(state: GameState) {
    disposeTree(this.actors);
    this.actorTick = createActors(this.actors, state);
    this.size = '';
  }

  resize(state: GameState, w: number, h: number, controlsHeight: number, controlsWidth: number) {
    if (!w || !h) return;
    const size = [w, h, controlsHeight, controlsWidth, window.devicePixelRatio].join('/');
    if (this.size === size) return;
    this.size = size;
    const board = boardOf(state);
    const view = framing(board, w, h, controlsHeight, controlsWidth);
    const { cx, cz, span, depth, pitch, tilt } = view;
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio, Math.sqrt(3200000 / (w * h))));
    this.renderer.setSize(w, h, false);
    const camera = this.camera;
    camera.fov = view.fov;
    camera.aspect = w / h;
    camera.position.set(cx, view.distance * tilt, cz + view.distance * Math.cos(pitch));
    camera.lookAt(cx, 0, cz);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] = view.offset;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.finish.resize(this.renderer, w, h);
    const r = Math.max(span, depth) * 0.73;
    this.sun.position.set(cx - r * 0.53, r * 1.43, cz - r * 0.75);
    this.sun.target.position.set(cx, 0, cz);
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: 3 * r + 10 });
    this.sun.shadow.camera.updateProjectionMatrix();
    disposeTree(this.landscape);
    this.terrainTick = createGarden(
      this.landscape,
      board,
      view,
      186 + (Number(state.mapName.replace('map', '')) || 1) * 73,
    );
  }

  playerPosition(state: GameState) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pos = new T.Vector3(state.player.pos.x / state.tileSize, 0.5, state.player.pos.y / state.tileSize).project(
      this.camera,
    );
    return { x: rect.left + ((1 + pos.x) * rect.width) / 2, y: rect.top + ((1 - pos.y) * rect.height) / 2 };
  }

  draw() {
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, now - this.last);
    this.time += dt;
    this.last = now;
    this.terrainTick?.(this.time);
    this.actorTick?.(this.time, dt);
    this.finish.paint(this.renderer, this.world, this.camera);
  }

  dispose() {
    disposeTree(this.world);
    this.sun.shadow.dispose();
    this.finish.dispose();
    this.renderer.dispose();
  }
}
