// The 3D bench: renderer, lights, desk, camera views, and drawing whatever
// circuit is in the model (rebuilding only the parts that changed).

import { batteryDef, buttonCap, ledScale, soundDef } from "./everyday";
import { makePowerSource, makeSounder, paintCap, resizeLed } from "./everydaymodels";
import * as THREE from "three";
import { DynRes } from "./dynres";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { arch, hop, makeBattery, makeBreadboard, makeButton, makeBuzzer, makeDesk, makeFlashlight, makeHand, makeLed, makeMotor, makeNpn, makePot, makeResistor, makeRgb, makeScreen, makeSensor, makeServo, makeSonar, makeTurret, makeBlock, makeDht, makeBmp, makeGear, makeDriver, makeEsc, makeStand, type Stand, makeF450, makeFc, makeRx, type Quadframe, makeTmp, makeUno, makeWire, makeModule, type ModulePart, type Button, type Buzzer, type Led, type Motor, type Pot, type Rgb, type Screen, type Sensor, type Servo, type Uno } from "./parts";
import { makeKitPart } from "./kitmodels";
import { kitPart } from "./kits";
import { makeSemi } from "./semimodels";
import { dcDef, servoDef } from "./motors";
import { makeDcMotor, servoLook } from "./motormodels";
import { semiDef } from "./semis";
import { pinWorld, standHeight, type Circuit, type Linked, type Placed } from "./model";
import { moduleDef } from "./modules";

/** Phones and tablets: fewer pixels and smaller shadows, so the 3D stays smooth. */
const LIGHT = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

export type View = "home" | "top" | "n" | "e" | "s" | "w" | "eye";

/** Azimuth (0 = from the south/front, 90 = east), elevation. */
const VIEWS: Record<View, [number, number]> = {
  home: [-35, 40],
  s: [0, 36],
  e: [90, 36],
  n: [180, 36],
  w: [270, 36],
  eye: [0, 12],
  top: [0, 89.5],
};

interface Drawn {
  sig: string;
  group: THREE.Group;
  led?: Led;
  button?: Button;
  uno?: Uno;
  sensor?: Sensor;
  buzzer?: Buzzer;
  pot?: Pot;
  rgb?: Rgb;
  servo?: Servo;
  motor?: Motor;
  stand?: Stand;
  quad?: Quadframe;
  screen?: Screen;
  mod?: ModulePart;
}

export class Bench {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private drawn = new Map<string, Drawn>();
  private drops = new Map<string, number>();
  private tween: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t0: number; ms?: number } | null = null;
  private flights = new Map<string, { from: THREE.Vector3; to: THREE.Vector3; t0: number; ms: number }>();
  private grows = new Map<string, { t0: number; ms: number }>();
  private highlight: THREE.BoxHelper | null = null;
  private highlightId: string | null = null;
  private pulseT0 = 0;
  private ghost: THREE.Group | null = null;
  private markers: THREE.Mesh[] = [];
  private center = new THREE.Vector3(-2, 8, 6);
  private radius = 160;
  private desk: THREE.Group;
  private hand: THREE.Group | null = null;
  private flashlight: THREE.Group | null = null;
  private clapT0 = 0;
  private sun: THREE.DirectionalLight;
  private xray = false;
  view: View | null = "home";
  onFrame: () => void = () => {};
  onView: (v: View | null) => void = () => {};

  constructor(private host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    if (LIGHT) this.dyn = new DynRes(this.renderer, { start: 1.5 });
    else this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    // Soft shadows cost a phone a lot of frames; the plain kind looks almost the same.
    this.renderer.shadowMap.type = LIGHT ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.prepend(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    this.scene.background = new THREE.Color("#3A2A1E");
    this.scene.fog = new THREE.Fog("#3A2A1E", 800, 1800);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#9aa4b2", 0.6));
    const sun = (this.sun = new THREE.DirectionalLight("#FFF1DE", 2.4));
    sun.position.set(-80, 220, 140);
    sun.castShadow = true;
    sun.shadow.mapSize.set(LIGHT ? 1024 : 2048, LIGHT ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -220, right: 220, top: 220, bottom: -220, near: 10, far: 700 });
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.desk = makeDesk();
    this.scene.add(this.desk);

    this.camera = new THREE.PerspectiveCamera(26, 1, 1, 5000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 60;
    this.controls.maxDistance = this.maxFloor;
    this.controls.maxPolarAngle = THREE.MathUtils.degToRad(84); // never under the desk
    this.controls.addEventListener("start", () => {
      this.untouched = false;
      this.tween = null;
      if (this.view) {
        this.view = null;
        this.onView(null);
      }
    });
    this.place(VIEWS.home, true);

    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    // Phones: draw every frame only while something moves (a finger on the
    // screen, a camera glide, a part dropping); 30 times a second while the
    // code runs; 4 times a second when nothing happens. Saves battery and
    // leaves the phone time for the chip and for taps.
    if (LIGHT) {
      const wake = () => (this.awakeUntil = performance.now() + 1200);
      for (const t of ["pointerdown", "pointermove", "wheel", "keydown"]) window.addEventListener(t, wake, { passive: true });
      this.controls.addEventListener("change", wake);
    }
    let last = 0;
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      if (this.paused) return;
      if (LIGHT) {
        // The camera keeps gliding after the finger lifts: while it still moves, draw every frame.
        if (!this.tween && this.controls.update()) this.awakeUntil = Math.max(this.awakeUntil, now + 300);
        const moving = now < this.awakeUntil || this.tween || this.drops.size || this.flights.size || this.grows.size || this.smokeBusy();
        const gap = moving ? 0 : this.busy ? 33 : 100;
        if (now - last < gap) return;
        // Sharpness follows the phone's speed while things move; still frames are fully sharp.
        if (moving) this.dyn?.moving(now);
        else if (this.busy) this.dyn?.steady();
        else this.dyn?.rest();
      }
      last = now;
      this.frame(now);
    };
    requestAnimationFrame(loop);
  }

  /** Mat colour, or null for the bare wooden desk. */
  setMat(color: string | null) {
    this.wake();
    this.scene.remove(this.desk);
    this.desk = makeDesk(color);
    this.scene.add(this.desk);
  }

  /** The colour of the room around the desk (the 3D background). */
  setRoom(color: string) {
    this.wake();
    (this.scene.background as THREE.Color).set(color);
    this.scene.fog?.color.set(color);
  }

  setShadows(on: boolean) {
    this.wake();
    this.sun.castShadow = on;
  }

  private wire = false;

  /** Wireframe: every part drawn as its skeleton of edges. */
  setWireframe(on: boolean) {
    this.wake();
    this.wire = on;
    for (const d of this.drawn.values()) this.applyWire(d.group);
  }

  private applyWire(g: THREE.Object3D) {
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if ("wireframe" in m && (m as THREE.MeshStandardMaterial).wireframe !== this.wire) {
          (m as THREE.MeshStandardMaterial).wireframe = this.wire;
          m.needsUpdate = true;
        }
      }
    });
  }

  /** X-ray: the Arduino and breadboards turn see-through, so wires under them show. */
  setXray(on: boolean) {
    this.wake();
    this.xray = on;
    for (const d of this.drawn.values()) if (d.uno || d.group.userData.board) this.applyXray(d.group);
  }

  private applyXray(g: THREE.Object3D) {
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.material) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        m.transparent = this.xray;
        m.opacity = this.xray ? 0.28 : 1;
        m.depthWrite = !this.xray;
        m.needsUpdate = true;
      }
    });
  }

  /** The bench as a PNG data URL (rendered fresh, at the current size). */
  snapshot(): string {
    this.select(null);
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL("image/png");
  }

  get canvas() {
    return this.renderer.domElement;
  }

  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    // A window still being created (a few pixels, or hidden) says nothing about
    // the screen: measuring then put the camera miles away in the PC app.
    if (w < 40 || h < 40) return;
    const before = this.camera.aspect;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.roomToStepBack();
    // Nobody has moved the camera yet: keep the bench framed for the new size.
    if (this.untouched && Math.abs(Math.log(this.camera.aspect / before)) > 0.08) {
      this.tween = null;
      this.measure();
      this.place(VIEWS[this.view ?? "home"], true, this.center, this.fitDistance(this.radius) * this.lastCloser);
      this.wake();
    }
  }

  /** True until the person moves the camera themselves (drag, scroll, pinch). */
  private untouched = true;
  /** How close the last automatic framing was (1 = everything just fits). */
  private lastCloser = 1;

  /** How far the camera may always step back (the build guide asks for more). */
  maxFloor = 1000;

  /**
   * On a narrow phone held upright, showing a whole drone or car needs the
   * camera much further away than on a PC, so the farthest zoom follows the
   * screen's shape and what is on the bench: always far enough to see it all.
   */
  private roomToStepBack() {
    const far = Math.max(this.maxFloor, this.fitDistance(this.radius) * 1.6);
    this.controls.maxDistance = far;
    // The haze must stay behind what is on the bench, even from far away.
    const fog = this.scene.fog;
    if (fog instanceof THREE.Fog) {
      fog.near = Math.max(fog.near, far * 0.8);
      fog.far = Math.max(fog.far, far * 1.8);
    }
    if (this.camera.far < far * 3) {
      this.camera.far = far * 3;
      this.camera.updateProjectionMatrix();
    }
  }

  // ─── Camera ──────────────────────────────────────────────────────────────────

  /** Distance that shows a sphere of `radius` whole, whatever the window shape. */
  private fitDistance(radius: number) {
    const v = THREE.MathUtils.degToRad(this.camera.fov / 2);
    // Even a very thin window never sends the camera absurdly far away.
    const h = Math.atan(Math.tan(v) * Math.min(4, Math.max(0.35, this.camera.aspect)));
    return (radius * 1.15) / Math.sin(Math.min(v, h));
  }

  private place([az, el]: [number, number], instant: boolean, target = this.center, distance = this.fitDistance(this.radius)) {
    const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
    const to = new THREE.Vector3(target.x + distance * Math.cos(e) * Math.sin(a), target.y + distance * Math.sin(e), target.z + distance * Math.cos(e) * Math.cos(a));
    if (instant) {
      this.camera.position.copy(to);
      this.controls.target.copy(target);
      this.controls.update();
      return;
    }
    this.tween = { from: this.camera.position.clone(), to, tFrom: this.controls.target.clone(), tTo: target.clone(), t0: performance.now() };
  }

  /** Frame everything on the bench (or the empty mat). */
  private measure() {
    const box = new THREE.Box3();
    for (const d of this.drawn.values()) box.expandByObject(d.group);
    if (box.isEmpty()) {
      this.center.set(-4, 0, 6);
      this.radius = 150;
      return;
    }
    box.getCenter(this.center);
    this.radius = Math.max(60, box.getSize(new THREE.Vector3()).length() / 2);
    this.roomToStepBack();
  }

  /** Look from a direction; `closer` below 1 comes nearer (0.6 = 60% of the distance that shows everything). */
  setView(v: View, closer = 1) {
    this.wake();
    this.view = v;
    this.lastCloser = closer;
    // A chosen view (Overview, Fit all…) is framing again: it follows the window.
    this.untouched = true;
    this.measure();
    this.place(VIEWS[v], false, this.center, this.fitDistance(this.radius) * closer);
    this.onView(v);
  }

  /** The camera as it is now, to put it back after taking pictures. */
  saveCamera() {
    return { pos: this.camera.position.clone(), target: this.controls.target.clone(), view: this.view };
  }

  restoreCamera(s: { pos: THREE.Vector3; target: THREE.Vector3; view: View | null }) {
    this.tween = null;
    this.camera.position.copy(s.pos);
    this.controls.target.copy(s.target);
    this.controls.update();
    this.view = s.view;
    this.wake();
  }

  /** Frame everything on the bench at once, no glide (for pictures). */
  frameNow(v: View, closer = 1) {
    this.tween = null;
    this.measure();
    this.place(VIEWS[v], true, this.center, this.fitDistance(this.radius) * closer);
  }

  fit() {
    this.wake();
    this.setView(this.view ?? "home");
  }

  zoom(factor: number) {
    this.wake();
    const dir = this.camera.position.clone().sub(this.controls.target);
    const len = THREE.MathUtils.clamp(dir.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.tween = { from: this.camera.position.clone(), to: this.controls.target.clone().add(dir.setLength(len)), tFrom: this.controls.target.clone(), tTo: this.controls.target.clone(), t0: performance.now() };
  }

  // ─── Build guide: parts that fly into place, wires that draw themselves ─────

  /** Fly part `id` from `from` (in the air or on the parts tray) to where it is now, in an arc. */
  fly(id: string, from: { x: number; z: number; y?: number }, ms: number) {
    const d = this.drawn.get(id);
    if (!d) return;
    const to = d.group.position.clone();
    const start = new THREE.Vector3(from.x, from.y ?? to.y, from.z);
    d.group.position.copy(start);
    this.flights.set(id, { from: start, to, t0: performance.now(), ms });
    this.wake(ms + 200);
  }

  /** Draw wire (or resistor) `id` from its first end to its last, over `ms`. */
  grow(id: string, ms: number) {
    const d = this.drawn.get(id);
    if (!d) return;
    d.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.grab) return;
      if (o.geometry instanceof THREE.TubeGeometry) o.geometry.setDrawRange(0, 0);
      else o.visible = false;
    });
    this.grows.set(id, { t0: performance.now(), ms });
    this.wake(ms + 200);
  }

  /** How much room a drawn part really takes on the desk (wheels stick out of their footprint). */
  partSize(id: string): { w: number; d: number } | null {
    const g = this.drawn.get(id)?.group;
    if (!g) return null;
    const s = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3());
    return { w: s.x, d: s.z };
  }

  /**
   * Move everything listed as one piece (the finished drone taking off): lifted by
   * `lift`, turned by `yaw` round the pivot, shifted by (dx, dz). (0, 0, 0, 0) puts it back.
   */
  pose(ids: string[], pivot: { x: number; z: number }, dx: number, lift: number, dz: number, yaw: number, tilt = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const id of ids) {
      const g = this.drawn.get(id)?.group;
      if (!g) continue;
      if (!g.userData.base) g.userData.base = { p: g.position.clone(), r: g.rotation.y };
      const b = g.userData.base as { p: THREE.Vector3; r: number };
      const x = b.p.x - pivot.x, z = b.p.z - pivot.z;
      g.position.set(pivot.x + dx + x * c + z * s, b.p.y + lift, pivot.z + dz - x * s + z * c);
      g.rotation.set(tilt, b.r + yaw, 0, "YXZ");
      if (!lift && !yaw && !dx && !dz) delete g.userData.base;
    }
    this.wake(200);
  }

  /** Is anything still flying or drawing? */
  get animating() {
    return this.flights.size > 0 || this.grows.size > 0;
  }

  /** Glide the camera to look at a point from the usual angle, from `distance` away. */
  lookAt(x: number, z: number, distance: number, ms = 900, angles: [number, number] = VIEWS.home, y = 6) {
    this.view = null;
    this.place(angles, false, new THREE.Vector3(x, y, z), distance);
    if (this.tween) this.tween.ms = ms;
    this.wake(ms + 200);
  }

  /** Glide back to see everything on the bench. */
  overview(closer = 1, ms = 900) {
    this.measure();
    this.view = "home";
    this.place(VIEWS.home, false, this.center, this.fitDistance(this.radius) * closer);
    if (this.tween) this.tween.ms = ms;
    this.wake(ms + 200);
  }

  /** Look closely at one part (for "Show me"). */
  focus(id: string) {
    this.wake();
    const d = this.drawn.get(id);
    if (!d) return;
    const box = new THREE.Box3().setFromObject(d.group);
    const c = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3()).length();
    this.view = null;
    this.onView(null);
    this.place([-20, 42], false, c, Math.max(110, size * 2.4));
    this.select(id);
    this.pulseT0 = performance.now();
    this.wake(1700);
  }

  // ─── Drawing the circuit ─────────────────────────────────────────────────────

  private build(c: Circuit, p: Placed): Drawn {
    if (p.type === "uno") {
      const uno = makeUno(0, 0, p.kind);
      return { sig: "", group: uno.group, uno };
    }
    if (p.type === "breadboard") {
      const group = makeBreadboard().group;
      group.userData.board = true;
      return { sig: "", group };
    }
    if (p.type === "led") {
      const led = makeLed(p.color ?? "#FF3B4E");
      resizeLed(led.group, ledScale(p.kind));
      return { sig: "", group: led.group, led };
    }
    if (p.type === "ldr" || p.type === "pir" || p.type === "mic") {
      const sensor = makeSensor(p.type);
      return { sig: "", group: sensor.group, sensor };
    }
    if (p.type === "servo") {
      const sd = servoDef(p.kind);
      const servo = makeServo(undefined, sd ? servoLook(sd) : undefined);
      return { sig: "", group: servo.group, servo };
    }
    if (p.type === "lcd") {
      const screen = makeScreen();
      return { sig: "", group: screen.group, screen };
    }
    if (p.type === "sonar") return { sig: "", group: makeSonar() };
    if (p.type === "turret") {
      const servo = makeTurret();
      return { sig: "", group: servo.group, servo };
    }
    if (p.type === "block") return { sig: "", group: makeBlock() };
    if (p.type === "kit") return { sig: "", group: makeKitPart(kitPart(p.kind)) };
    if (p.type === "semi") return { sig: "", group: makeSemi(semiDef(p.kind)) };
    if (p.type === "dht") return { sig: "", group: makeDht(p.kind === "dht11") };
    if (p.type === "driver") return { sig: "", group: makeDriver() };
    if (p.type === "esc") return { sig: "", group: makeEsc() };
    if (p.type === "fc") return { sig: "", group: makeFc() };
    if (p.type === "rx") return { sig: "", group: makeRx() };
    if (p.type === "f450") {
      const quad = makeF450();
      return { sig: "", group: quad.group, quad };
    }
    if (p.type === "bldc") {
      const stand = makeStand();
      return { sig: "", group: stand.group, stand };
    }
    if (p.type === "gear") {
      const motor = makeGear();
      return { sig: "", group: motor.group, motor };
    }
    if (p.type === "bmp") return { sig: "", group: makeBmp() };
    if (p.type === "mod") {
      const def = moduleDef(p.kind);
      if (def) {
        const mod = makeModule(def);
        return { sig: "", group: mod.group, mod };
      }
    }
    if (p.type === "npn") return { sig: "", group: makeNpn() };
    if (p.type === "motor") {
      const md = dcDef(p.kind);
      const motor = md ? makeDcMotor(md) : makeMotor();
      return { sig: "", group: motor.group, motor };
    }
    if (p.type === "tmp") return { sig: "", group: makeTmp() };
    if (p.type === "battery") { const bd = batteryDef(p.kind); return { sig: "", group: bd ? makePowerSource(bd) : makeBattery(p.volts ?? 9) }; }
    if (p.type === "rgb") {
      const rgb = makeRgb();
      return { sig: "", group: rgb.group, rgb };
    }
    if (p.type === "buzzer") {
      const sd = soundDef(p.kind);
      const buzzer = sd && sd.look !== "buzzer" ? makeSounder(sd.look, sd.dia) : makeBuzzer(p.kind === "piezo" || !!sd?.passive);
      return { sig: "", group: buzzer.group, buzzer };
    }
    if (p.type === "pot") {
      const pot = makePot();
      pot.setValue(p.value ?? 0.5);
      return { sig: "", group: pot.group, pot };
    }
    const button = makeButton();
    if (buttonCap(p.kind)) paintCap(button.group, buttonCap(p.kind)!);
    void c;
    return { sig: "", group: button.group, button };
  }

  private linkPoints(c: Circuit, l: Linked): [THREE.Vector3, THREE.Vector3] | null {
    const a = pinWorld(c, l.a), b = pinWorld(c, l.b);
    return a && b ? [a, b] : null;
  }

  /** Bring the scene in line with the model. New parts drop in if `animate`. */
  private hidden = new Set<string>();

  /** Parts hidden from the bench (the Browser's eye buttons). */
  setHidden(ids: Set<string>) {
    this.wake();
    this.hidden = new Set(ids);
    for (const [id, d] of this.drawn) d.group.visible = !this.hidden.has(id);
  }

  sync(c: Circuit, animate: boolean) {
    this.wake();
    const seen = new Set<string>();
    for (const p of c.parts) {
      seen.add(p.id);
      const y = standHeight(c, p);
      const sig = `${p.type}|${p.kind ?? ""}|${p.color ?? ""}|${p.volts ?? ""}`;
      let d = this.drawn.get(p.id);
      if (!d || d.sig !== sig) {
        if (d) this.scene.remove(d.group);
        d = { ...this.build(c, p), sig };
        d.group.userData.id = p.id;
        if (this.xray && (d.uno || d.group.userData.board)) this.applyXray(d.group);
        this.drawn.set(p.id, d);
        this.scene.add(d.group);
        if (animate) this.drops.set(p.id, performance.now());
      }
      d.group.userData.baseY = y;
      if (!this.drops.has(p.id)) d.group.position.set(p.x, y, p.z);
      else d.group.position.x = p.x, d.group.position.z = p.z;
      d.group.rotation.y = (p.rot * Math.PI) / 2;
      d.pot?.setValue(p.value ?? 0.5);
    }
    for (const l of c.links) {
      seen.add(l.id);
      const pts = this.linkPoints(c, l);
      if (!pts) continue;
      const [a, b] = pts;
      const sig = `${l.type}|${l.color}|${l.ohms ?? ""}|${a.toArray().map((v) => v.toFixed(2))}|${b.toArray().map((v) => v.toFixed(2))}`;
      const d = this.drawn.get(l.id);
      if (d && d.sig === sig) continue;
      if (d) this.scene.remove(d.group);
      const group = l.type === "resistor" ? makeResistor(a, b, l.ohms ?? 220) : makeWire(route(a, b), l.color ?? "#E2464F");
      group.userData.id = l.id;
      this.drawn.set(l.id, { sig, group });
      this.scene.add(group);
    }
    for (const [id, d] of this.drawn) {
      if (seen.has(id)) continue;
      this.scene.remove(d.group);
      this.drawn.delete(id);
      if (this.highlightId === id) this.select(null);
    }
    for (const [id, d] of this.drawn) d.group.visible = !this.hidden.has(id);
    if (this.wire) for (const d of this.drawn.values()) this.applyWire(d.group);
    if (this.highlightId) this.select(this.highlightId);
  }

  setLed(id: string, level: number) {
    this.drawn.get(id)?.led?.setLevel(level);
  }

  setBurnt(id: string, burnt: boolean) {
    this.wake();
    this.drawn.get(id)?.led?.setBurnt(burnt);
  }

  // ─── Smoke: a part that burns out puffs for a few seconds ───────────────────
  private puffs: { sprite: THREE.Sprite; t0: number; life: number; vx: number; vz: number }[] = [];
  private smokeTex: THREE.Texture | null = null;
  private flash: { sprite: THREE.Sprite; t0: number } | null = null;

  /** A pop of light and a plume of smoke rising from part `id`. */
  smoke(id: string) {
    this.wake();
    const d = this.drawn.get(id);
    if (!d) return;
    const at = new THREE.Vector3();
    d.group.getWorldPosition(at);
    at.y += 8;
    if (!this.smokeTex) {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d")!;
      const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, "rgba(255,255,255,0.9)");
      grad.addColorStop(0.5, "rgba(255,255,255,0.35)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      this.smokeTex = new THREE.CanvasTexture(c);
    }
    const now = performance.now();
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: "#FFD27A", blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    flash.position.copy(at);
    flash.scale.setScalar(40);
    this.scene.add(flash);
    if (this.flash) this.scene.remove(this.flash.sprite);
    this.flash = { sprite: flash, t0: now };
    for (let i = 0; i < 40; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, color: i % 3 ? "#5A5A5A" : "#8A8A8A", depthWrite: false, transparent: true, opacity: 0 }));
      sp.position.copy(at);
      this.scene.add(sp);
      this.puffs.push({ sprite: sp, t0: now + i * 110, life: 2200 + Math.random() * 900, vx: (Math.random() - 0.5) * 6, vz: (Math.random() - 0.5) * 6 });
    }
  }

  private smokeBusy() {
    return this.puffs.length > 0 || !!this.flash;
  }

  private smokeStep(now: number) {
    if (this.flash) {
      const k = (now - this.flash.t0) / 350;
      (this.flash.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - k);
      this.flash.sprite.scale.setScalar(40 + k * 30);
      if (k >= 1) (this.scene.remove(this.flash.sprite), (this.flash = null));
    }
    if (!this.puffs.length) return;
    this.puffs = this.puffs.filter((p) => {
      const k = (now - p.t0) / p.life;
      if (k < 0) return true;
      if (k >= 1) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        return false;
      }
      const s = p.sprite;
      s.position.y += 0.35;
      s.position.x += p.vx * 0.016;
      s.position.z += p.vz * 0.016;
      s.scale.setScalar(6 + k * 26);
      (s.material as THREE.SpriteMaterial).opacity = (k < 0.15 ? k / 0.15 : 1 - k) * 0.55;
      return true;
    });
  }

  /**
   * The Hand tool on the bench: a hand (or a flashlight) hovering at `height` mm
   * over (x, z), or hidden when `kind` is null.
   */
  private handSize = 0.6;
  private lamp: THREE.Group | null = null;
  private spots: THREE.Mesh[] = [];
  private ring: THREE.Mesh | null = null;

  /** A soft circle of light on the bench, where a lamp shines. */
  private spot(i: number): THREE.Mesh {
    if (!this.spots[i]) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: "#FFE680", transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.rotation.x = -Math.PI / 2;
      m.raycast = () => {};
      m.renderOrder = 2;
      this.scene.add(m);
      this.spots[i] = m;
    }
    return this.spots[i];
  }

  /**
   * The hand or the held flashlight over (x, z), `height` mm above the bench,
   * `size` 1 = life size. `spotR` is the radius of the light circle it makes.
   */
  setHand(kind: "hand" | "light" | null, x = 0, z = 0, height = 40, size = 0.6, spotR = 0, floor = 0) {
    this.wake();
    if (!this.hand) {
      this.hand = makeHand();
      this.flashlight = makeFlashlight().group;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: "#7FD4FF", transparent: true, opacity: 0.8, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.raycast = () => {};
      this.ring = ring;
      this.scene.add(this.hand, this.flashlight, ring);
    }
    this.handSize = size;
    this.hand.visible = kind === "hand";
    this.flashlight!.visible = kind === "light";
    // The palm's centre sits over the pointer.
    this.hand.position.set(x, floor + height + 9 * size, z - 20 * size);
    this.hand.scale.setScalar(size);
    this.flashlight!.scale.setScalar(size);
    this.flashlight!.position.set(x, floor + height + 8 * size, z);
    // Where it is on the bench: a ring under the hand, a light circle under the lamp.
    this.ring!.visible = kind === "hand";
    this.ring!.position.set(x, floor + 0.3, z);
    this.ring!.scale.setScalar(40 * size);
    const sp = this.spot(0);
    sp.visible = kind === "light";
    sp.position.set(x, floor + 0.4, z);
    sp.scale.setScalar(spotR);
  }

  /** A lamp put down on the bench, shining on (x, z); null picks it up. */
  setLamp(at: { x: number; z: number; height: number; size: number; spotR: number; floor: number } | null) {
    this.wake();
    if (!this.lamp) {
      this.lamp = makeFlashlight().group;
      this.scene.add(this.lamp);
    }
    this.lamp.visible = !!at;
    const sp = this.spot(1);
    sp.visible = !!at;
    if (!at) return;
    this.lamp.scale.setScalar(at.size);
    this.lamp.position.set(at.x, at.floor + at.height + 8 * at.size, at.z);
    sp.position.set(at.x, at.floor + 0.4, at.z);
    sp.scale.setScalar(at.spotR);
  }

  /** A clap: the hand jumps a little. */
  clap() {
    this.wake();
    this.clapT0 = performance.now();
  }

  setScreen(id: string, lines: [string, string], backlight: boolean) {
    this.drawn.get(id)?.screen?.show(lines, backlight);
  }

  setMotor(id: string, rps: number) {
    this.drawn.get(id)?.motor?.setSpeed(rps);
  }

  setQuad(id: string, rps: [number, number, number, number]) {
    this.drawn.get(id)?.quad?.setSpins(rps);
  }

  setStand(id: string, rpm: number, grams: number) {
    this.drawn.get(id)?.stand?.set(rpm, grams);
  }

  setServo(id: string, deg: number) {
    this.drawn.get(id)?.servo?.setAngle(deg);
  }

  setRgb(id: string, r: number, g: number, b: number) {
    this.drawn.get(id)?.rgb?.setLevels(r, g, b);
  }

  setBuzzer(id: string, on: boolean) {
    this.drawn.get(id)?.buzzer?.setOn(on);
  }

  /** Paint an OLED's glass: lit(x, y) for each of its 128×64 pixels, at a brightness 0–1. */
  drawOled(id: string, lit: ((x: number, y: number) => boolean) | null, brightness = 1) {
    let screen: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | undefined;
    this.drawn.get(id)?.group.traverse((o) => (screen ??= o.userData.screen));
    if (!screen) return;
    const { ctx, tex } = screen;
    const img = ctx.createImageData(128, 64);
    // Lit: a slightly blue white, like the real panels; dark: nearly black glass.
    const on = [Math.round(205 * brightness + 30), Math.round(232 * brightness + 20), Math.round(255 * brightness)];
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 128; x++) {
        const i = (y * 128 + x) * 4;
        const l = lit?.(x, y);
        img.data[i] = l ? on[0] : 3;
        img.data[i + 1] = l ? on[1] : 4;
        img.data[i + 2] = l ? on[2] : 6;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    tex.needsUpdate = true;
    this.wake();
  }

  /** A kit module's board light and output levels. */
  setMod(id: string, active: boolean, levels: number[]) {
    this.drawn.get(id)?.mod?.set(active, levels);
  }

  setSensor(id: string, on: boolean) {
    this.drawn.get(id)?.sensor?.setActive(on);
  }

  setPressed(id: string, down: boolean) {
    this.drawn.get(id)?.button?.setPressed(down);
  }

  setBoardLeds(power: boolean, pin13: boolean) {
    for (const d of this.drawn.values()) {
      d.uno?.setPowerLed(power);
      d.uno?.setPin13Led(pin13);
    }
  }

  select(id: string | null) {
    this.wake();
    if (this.highlight) {
      this.scene.remove(this.highlight);
      this.highlight.dispose();
      this.highlight = null;
    }
    this.highlightId = id;
    const d = id ? this.drawn.get(id) : null;
    if (d) {
      this.highlight = new THREE.BoxHelper(d.group, 0xff6f86);
      this.scene.add(this.highlight);
    }
  }

  // ─── Ghosts and pin markers (for placing and wiring) ─────────────────────────

  showGhost(p: Placed | null, c: Circuit) {
    this.wake();
    if (this.ghost) {
      this.scene.remove(this.ghost);
      this.ghost = null;
    }
    if (!p) return;
    const g = this.build(c, p).group;
    const see = (m: THREE.Material) => {
      const cm = m.clone();
      cm.transparent = true;
      cm.opacity = 0.55;
      return cm;
    };
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.material) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(see) : see(mesh.material);
      o.raycast = () => {};
    });
    g.position.set(p.x, standHeight(c, p), p.z);
    g.rotation.y = (p.rot * Math.PI) / 2;
    this.ghost = g;
    this.scene.add(g);
  }

  showMarkers(points: { pos: THREE.Vector3; color: number }[]) {
    this.wake();
    for (const m of this.markers) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.markers = points.map(({ pos, color }) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.35, 8, 24), new THREE.MeshBasicMaterial({ color, depthTest: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(pos).add(new THREE.Vector3(0, 0.3, 0));
      m.renderOrder = 10;
      this.scene.add(m);
      return m;
    });
  }

  private probes: THREE.Group[] = [];

  /** Multimeter probe pens touching pins (red, black). */
  showProbes(points: { pos: THREE.Vector3; color: number }[]) {
    this.wake();
    for (const p of this.probes) {
      this.scene.remove(p);
      p.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    }
    this.probes = points.map(({ pos, color }) => {
      const g = new THREE.Group();
      const body = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.7, 6, 12), new THREE.MeshStandardMaterial({ color: "#C8CDD2", metalness: 0.9, roughness: 0.3 }));
      tip.rotation.x = Math.PI;
      tip.position.y = 3;
      const pen = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.6, 34, 16), body);
      pen.position.y = 6 + 17;
      const guard = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 1.6, 16), body);
      guard.position.y = 10;
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 40, 8), body);
      cable.position.set(0, 6 + 34 + 18, 0);
      g.add(tip, pen, guard, cable);
      g.position.copy(pos);
      g.rotation.z = color === 0xe53935 ? 0.35 : -0.35;
      g.traverse((o) => {
        o.castShadow = true;
        o.raycast = () => {};
      });
      this.scene.add(g);
      return g;
    });
  }

  // ─── Pointer helpers ─────────────────────────────────────────────────────────

  private ray(e: { clientX: number; clientY: number }) {
    const r = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return ray;
  }

  /** Where the pointer meets the mat (or a plane at height y). */
  ground(e: { clientX: number; clientY: number }, y = 0): THREE.Vector3 | null {
    const hit = new THREE.Vector3();
    return this.ray(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), hit) ? hit : null;
  }

  /** The part under the pointer, if any. */
  pick(e: { clientX: number; clientY: number }): string | null {
    const hits = this.ray(e).intersectObjects([...this.drawn.values()].filter((d) => d.group.visible).map((d) => d.group), true);
    for (const h of hits) {
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.id) o = o.parent;
      if (o) return o.userData.id as string;
    }
    return null;
  }

  /** Screen position (CSS pixels in the canvas) of a world point. */
  screen(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: ((v.x + 1) / 2) * r.width + r.left, y: ((1 - v.y) / 2) * r.height + r.top };
  }

  /** Set while the code runs, so phones keep drawing the LEDs often enough. */
  busy = false;
  /** Set while the Test room covers the bench: nothing to draw. */
  paused = false;
  /** Phones: sharpness that follows the phone's speed. */
  private dyn: DynRes | null = null;
  private awakeUntil = 0;
  /** Ask for smooth drawing for a moment (something changed on the bench). */
  wake(ms = 800) {
    this.awakeUntil = Math.max(this.awakeUntil, performance.now() + ms);
  }

  private frame(now: number) {
    this.smokeStep(now);
    for (const d of this.drawn.values()) d.mod?.tick?.(now);
    if (this.tween) {
      const k = Math.min(1, (now - this.tween.t0) / (this.tween.ms ?? 650));
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.camera.position.lerpVectors(this.tween.from, this.tween.to, e);
      this.controls.target.lerpVectors(this.tween.tFrom, this.tween.tTo, e);
      if (k >= 1) this.tween = null;
    }
    for (const [id, f] of this.flights) {
      const d = this.drawn.get(id);
      const k = Math.min(1, (now - f.t0) / f.ms);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      if (d) {
        d.group.position.lerpVectors(f.from, f.to, e);
        d.group.position.y += 34 * Math.sin(Math.PI * e);
      }
      if (k >= 1) {
        d?.group.position.copy(f.to);
        this.flights.delete(id);
      }
    }
    for (const [id, g] of this.grows) {
      const d = this.drawn.get(id);
      const k = Math.min(1, (now - g.t0) / g.ms);
      d?.group.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || o.userData.grab) return;
        if (o.geometry instanceof THREE.TubeGeometry) {
          const per = (o.geometry.parameters.radialSegments ?? 8) * 6;
          const all = o.geometry.index ? o.geometry.index.count : Infinity;
          o.geometry.setDrawRange(0, k >= 1 ? Infinity : Math.floor((all / per) * k) * per);
        } else if (k >= 1) o.visible = true;
      });
      if (k >= 1) this.grows.delete(id);
    }
    for (const [id, t0] of this.drops) {
      const d = this.drawn.get(id);
      const k = Math.min(1, (now - t0) / 500);
      if (d) d.group.position.y = (d.group.userData.baseY ?? 0) + 60 * Math.pow(1 - k, 3);
      if (k >= 1) this.drops.delete(id);
    }
    if (this.hand?.visible) {
      const k = (now - this.clapT0) / 300;
      this.hand.scale.setScalar(this.handSize * (k < 1 ? 1 + 0.12 * Math.sin(k * Math.PI) : 1));
    }
    if (this.highlight) {
      this.highlight.update();
      const k = (now - this.pulseT0) / 1600;
      (this.highlight.material as THREE.LineBasicMaterial).color.setHSL(0.97, 1, k < 1 ? 0.6 + 0.25 * Math.sin(k * 12) : 0.71);
    }
    // On phones the loop has already moved the camera this frame (moving it twice would halve the glide).
    if (!LIGHT || this.tween) this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.onFrame();
  }
}

/** A wire's path: a low hop between nearby holes, an arch over longer gaps. */
export function route(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
  const flat = Math.hypot(a.x - b.x, a.z - b.z);
  if (flat < 32 && Math.abs(a.y - b.y) < 1) return hop(a, b, 2.5 + flat * 0.06);
  return arch(a, b, 12 + flat * 0.14, 0);
}
