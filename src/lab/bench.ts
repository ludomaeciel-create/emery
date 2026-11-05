// The 3D bench: renderer, lights, the desk, camera views, picking and the
// little "drop in" animation when a build step places parts.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { makeDesk } from "./parts";

export type View = "home" | "top" | "n" | "e" | "s" | "w" | "eye";

export const VIEW_NAMES: Record<View, string> = {
  home: "Overview",
  top: "Bird's eye",
  n: "North",
  e: "East",
  s: "South",
  w: "West",
  eye: "Eye level",
};

/** Azimuth (0 = from the south/front, 90 = east), elevation, distance. */
const VIEWS: Record<View, [number, number, number]> = {
  home: [-35, 40, 430],
  s: [0, 36, 420],
  e: [90, 36, 420],
  n: [180, 36, 420],
  w: [270, 36, 420],
  eye: [0, 12, 400],
  top: [0, 89.5, 430],
};

const CENTER = new THREE.Vector3(-2, 8, 6);

export class Bench {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private parts = new Map<string, THREE.Group>();
  private drops: { o: THREE.Group; t0: number }[] = [];
  private tween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t0: number } | null = null;
  private highlight: THREE.BoxHelper | null = null;
  private pulse: { o: THREE.Object3D; t0: number } | null = null;
  view: View | null = "home";
  onPick: (id: string | null) => void = () => {};
  onView: (v: View | null) => void = () => {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    this.scene.background = new THREE.Color("#3A2A1E");
    this.scene.fog = new THREE.Fog("#3A2A1E", 700, 1600);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#9aa4b2", 0.6));
    const sun = new THREE.DirectionalLight("#FFF1DE", 2.4);
    sun.position.set(-80, 220, 140);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200, near: 10, far: 700 });
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.scene.add(makeDesk());

    this.camera = new THREE.PerspectiveCamera(26, 1, 1, 5000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 90;
    this.controls.maxDistance = 900;
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(84); // never under the desk
    this.controls.target.copy(CENTER);
    this.controls.addEventListener("start", () => {
      this.tween = null;
      if (this.view) {
        this.view = null;
        this.onView(null);
      }
    });
    this.place(VIEWS.home, CENTER, true);

    this.pickHandlers();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    const loop = (now: number) => {
      this.frame(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private spot([az, el, d]: [number, number, number], target: THREE.Vector3) {
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
    return new THREE.Vector3(target.x + d * Math.cos(e) * Math.sin(a), target.y + d * Math.sin(e), target.z + d * Math.cos(e) * Math.cos(a));
  }

  private place(v: [number, number, number], target: THREE.Vector3, instant: boolean) {
    const to = this.spot(v, target);
    if (instant) {
      this.camera.position.copy(to);
      this.controls.target.copy(target);
      this.controls.update();
      return;
    }
    this.tween = { from: this.camera.position.clone(), to, tFrom: this.controls.target.clone(), tTo: target.clone(), t0: performance.now() };
  }

  setView(v: View) {
    this.view = v;
    this.place(VIEWS[v], CENTER, false);
    this.onView(v);
  }

  zoom(factor: number) {
    const dir = this.camera.position.clone().sub(this.controls.target);
    const len = THREE.MathUtils.clamp(dir.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.tween = { from: this.camera.position.clone(), to: this.controls.target.clone().add(dir.setLength(len)), tFrom: this.controls.target.clone(), tTo: this.controls.target.clone(), t0: performance.now() };
  }

  /** Look closely at one part (for "Show me"). */
  focus(id: string) {
    const o = this.parts.get(id);
    if (!o) return;
    const box = new THREE.Box3().setFromObject(o);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    this.view = null;
    this.onView(null);
    this.place([-20, 42, Math.max(140, size * 2.6)], c, false);
    this.select(id);
    this.pulse = { o, t0: performance.now() };
  }

  add(id: string, o: THREE.Group, animate: boolean) {
    if (this.parts.has(id)) return;
    this.parts.set(id, o);
    this.scene.add(o);
    if (animate) {
      o.position.y = 60;
      this.drops.push({ o, t0: performance.now() });
    } else o.position.y = 0;
  }

  remove(id: string) {
    const o = this.parts.get(id);
    if (!o) return;
    this.scene.remove(o);
    this.parts.delete(id);
    if (this.highlight && this.highlight.userData.id === id) this.select(null);
  }

  select(id: string | null) {
    if (this.highlight) {
      this.scene.remove(this.highlight);
      this.highlight.dispose();
      this.highlight = null;
    }
    const o = id ? this.parts.get(id) : null;
    if (o) {
      this.highlight = new THREE.BoxHelper(o, 0xff6f86);
      this.highlight.userData.id = id;
      this.scene.add(this.highlight);
    }
  }

  private pickHandlers() {
    const el = this.renderer.domElement;
    const ray = new THREE.Raycaster();
    let down: { x: number; y: number } | null = null;
    el.addEventListener("pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }));
    el.addEventListener("pointerup", (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5 || e.button !== 0) return;
      down = null;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      const hits = ray.intersectObjects([...this.parts.values()], true);
      for (const h of hits) {
        let o: THREE.Object3D | null = h.object;
        while (o && !o.userData.id) o = o.parent;
        if (o && (o as THREE.Sprite).isSprite !== true) {
          this.select(o.userData.id);
          this.onPick(o.userData.id);
          return;
        }
      }
      this.select(null);
      this.onPick(null);
    });
  }

  private frame(now: number) {
    if (this.tween) {
      const k = Math.min(1, (now - this.tween.t0) / 650);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.camera.position.lerpVectors(this.tween.from, this.tween.to, e);
      this.controls.target.lerpVectors(this.tween.tFrom, this.tween.tTo, e);
      if (k >= 1) this.tween = null;
    }
    this.drops = this.drops.filter((d) => {
      const k = Math.min(1, (now - d.t0) / 500);
      const bounce = 1 - Math.pow(1 - k, 3);
      d.o.position.y = 60 * (1 - bounce);
      return k < 1;
    });
    if (this.highlight) this.highlight.update();
    if (this.pulse && this.highlight) {
      const k = (now - this.pulse.t0) / 1600;
      (this.highlight.material as THREE.LineBasicMaterial).color.setHSL(0.97, 1, 0.6 + 0.25 * Math.sin(k * 12));
      if (k > 1) this.pulse = null;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
