// The test room: a floor with walls and boxes where a two-wheeled robot car
// drives on its own code. The circuit stays on the bench; this room only takes
// the volts across the two gear motors (left = the one on the left of the
// bench) and gives back what the car's ultrasonic sensor hears.
//
// Units are millimetres. The car's origin is the middle of its wheel axle;
// heading 0 looks along +x, and a bigger heading turns it to the right.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { makeBattery, makeDriver, makeGear, makeSonar, makeUno, type Motor } from "./parts";

const ROOM_W = 2400, ROOM_D = 1600, WALL = 160;
const BOX = 150; // the boxes are 15 cm cubes
const TRACK = 156; // wheel to wheel
const BODY_R = 100; // the car seen from above, as a circle around its middle
const BODY_X = 45; // where that middle is, ahead of the axle
const EYE_X = 150; // where the sensor's eyes are, ahead of the axle
/** A TT gear motor on 4 × AA through an L298N: about 680 mm/s at 6 V across it. */
const MM_PER_S_PER_VOLT = 680 / 6;

interface Box {
  mesh: THREE.Mesh;
  x: number;
  z: number;
}

export class TestRoom {
  readonly el: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private car = new THREE.Group();
  private wheels: Motor[] = [];
  private boxes: Box[] = [];
  private raf = 0;
  private x = -700;
  private z = 300;
  private heading = -0.35;
  private vl = 0; // wheel speeds now, mm/s (they lag the volts a little)
  private vr = 0;
  private targetL = 0;
  private targetR = 0;
  private dragging: Box | null = null;
  private ray = new THREE.Raycaster();
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  follow = false;
  /** The car ran into something on the last step. */
  bumped = false;
  onBump: (bumped: boolean) => void = () => {};

  constructor(host: HTMLElement) {
    this.el = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.append(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(42, 1, 10, 20000);
    this.camera.position.set(-1250, 1050, 1350);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(-250, 0, 100);
    this.controls.maxPolarAngle = Math.PI / 2.1;
    this.controls.minDistance = 300;
    this.controls.maxDistance = 6000;
    this.build();
    const el = this.renderer.domElement;
    el.addEventListener("pointerdown", (e) => this.down(e));
    el.addEventListener("pointermove", (e) => this.move(e));
    window.addEventListener("pointerup", () => this.up());
  }

  private build() {
    const s = this.scene;
    s.background = new THREE.Color("#1A222E");
    s.add(new THREE.HemisphereLight("#EAF1FF", "#3A2E22", 1.1));
    const sun = new THREE.DirectionalLight("#FFF4E5", 1.6);
    sun.position.set(-900, 2400, 1300);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -1500, right: 1500, top: 1100, bottom: -1100, near: 100, far: 6000 });
    s.add(sun);
    // A tiled floor, 20 cm tiles, so you can see how far the car goes.
    const tile = document.createElement("canvas");
    tile.width = tile.height = 128;
    const g = tile.getContext("2d")!;
    g.fillStyle = "#C9CED4";
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "#AEB4BB";
    g.lineWidth = 3;
    g.strokeRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(tile);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(ROOM_W / 200, ROOM_D / 200);
    tex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    const wallMat = new THREE.MeshStandardMaterial({ color: "#E9E4DA", roughness: 0.85 });
    for (const [w, d, x, z] of [[ROOM_W + 40, 20, 0, -ROOM_D / 2 - 10], [ROOM_W + 40, 20, 0, ROOM_D / 2 + 10], [20, ROOM_D, -ROOM_W / 2 - 10, 0], [20, ROOM_D, ROOM_W / 2 + 10, 0]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL, d), wallMat);
      m.position.set(x, WALL / 2, z);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
    }
    const card = new THREE.MeshStandardMaterial({ color: "#C49A6C", roughness: 0.9 });
    for (const [x, z] of [[-150, -350], [450, 250], [750, -450], [-500, 520]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(BOX, BOX, BOX), card);
      m.position.set(x, BOX / 2, z);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      this.boxes.push({ mesh: m, x, z });
    }
    this.buildCar();
    s.add(this.car);
  }

  private buildCar() {
    const c = this.car;
    // Clear acrylic chassis on top of the motors.
    const plate = new THREE.Mesh(new THREE.BoxGeometry(210, 3, 140), new THREE.MeshPhysicalMaterial({ color: "#DDEAF5", transparent: true, opacity: 0.45, roughness: 0.15 }));
    plate.position.set(BODY_X, 46, 0);
    c.add(plate);
    // Two gear motors with wheels: left on −z, right on +z.
    const left = makeGear(), right = makeGear();
    left.group.rotation.y = Math.PI / 2;
    left.group.position.set(6, 0, -66);
    right.group.rotation.y = -Math.PI / 2;
    right.group.position.set(-6, 0, 66);
    c.add(left.group, right.group);
    this.wheels = [left, right];
    // A ball caster at the front.
    const caster = new THREE.Mesh(new THREE.SphereGeometry(10, 18, 14), new THREE.MeshStandardMaterial({ color: "#C8CDD2", metalness: 0.8, roughness: 0.25 }));
    caster.position.set(115, 10, 0);
    c.add(caster);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 26, 16), new THREE.MeshStandardMaterial({ color: "#222" }));
    post.position.set(115, 32, 0);
    c.add(post);
    // On the plate: the Arduino, the driver, the battery pack; the sensor at the front.
    const uno = makeUno().group;
    uno.position.set(-25, 47.5, 0);
    uno.rotation.y = Math.PI / 2;
    const drv = makeDriver();
    drv.position.set(60, 44, -32);
    const bat = makeBattery(6);
    bat.position.set(65, 47.5, 38);
    bat.rotation.y = Math.PI / 2;
    const sonar = makeSonar();
    sonar.rotation.y = Math.PI / 2;
    sonar.position.set(EYE_X - 8, 47.5, 0);
    c.add(uno, drv, bat, sonar);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.castShadow = true;
      if ((o as THREE.Light).isLight) o.visible = false;
    });
    this.place();
  }

  private place() {
    this.car.position.set(this.x, 0, this.z);
    this.car.rotation.y = -this.heading;
  }

  /** Put the car back where it started, stopped. */
  reset() {
    this.x = -700;
    this.z = 300;
    this.heading = -0.35;
    this.vl = this.vr = 0;
    this.place();
  }

  /** Volts across the left and right motors (+ = forward). */
  setWheels(left: number, right: number) {
    // Below about 1 V a TT motor can't overcome its own gears.
    const speed = (v: number) => (Math.abs(v) < 1 ? 0 : v * MM_PER_S_PER_VOLT);
    this.targetL = speed(left);
    this.targetR = speed(right);
  }

  private hits(x: number, z: number, heading = this.heading) {
    const cx = x + Math.cos(heading) * BODY_X, cz = z + Math.sin(heading) * BODY_X;
    if (Math.abs(cx) > ROOM_W / 2 - BODY_R || Math.abs(cz) > ROOM_D / 2 - BODY_R) return true;
    for (const b of this.boxes) {
      const dx = Math.max(Math.abs(cx - b.x) - BOX / 2, 0), dz = Math.max(Math.abs(cz - b.z) - BOX / 2, 0);
      if (dx * dx + dz * dz < BODY_R * BODY_R) return true;
    }
    return false;
  }

  /** Move the car on by `dt` seconds of the chip's time. */
  advance(dt: number) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    const k = Math.min(1, dt / 0.15); // the car speeds up and slows down over ~0.15 s
    this.vl += (this.targetL - this.vl) * k;
    this.vr += (this.targetR - this.vr) * k;
    const v = (this.vl + this.vr) / 2;
    const turn = (this.vl - this.vr) / TRACK; // left wheel faster: it turns right
    const h = this.heading + turn * dt;
    const nx = this.x + Math.cos(h) * v * dt, nz = this.z + Math.sin(h) * v * dt;
    let bumped = false;
    if (this.hits(nx, nz, h)) {
      bumped = true;
      // Scraping along a wall or a box corner: slide along it (as a real car
      // does, slowly) if one direction is free; else only turn, if there is room.
      if (!this.hits(nx, this.z, h)) (this.x += (nx - this.x) * 0.5), (this.heading = h);
      else if (!this.hits(this.x, nz, h)) (this.z += (nz - this.z) * 0.5), (this.heading = h);
      else if (!this.hits(this.x, this.z, h)) this.heading = h;
    } else {
      this.x = nx;
      this.z = nz;
      this.heading = h;
    }
    if (bumped !== this.bumped) this.onBump(bumped);
    this.bumped = bumped;
    for (const [i, w] of this.wheels.entries()) w.setSpeed(((i === 0 ? this.vl : this.vr) / (Math.PI * 65)) * (i === 0 ? 1 : -1));
    this.place();
  }

  /** What the HC-SR04 at the front hears back, in mm (Infinity: nothing within 4 m). */
  sonarMm(): number {
    const ox = this.x + Math.cos(this.heading) * EYE_X, oz = this.z + Math.sin(this.heading) * EYE_X;
    let best = Infinity;
    for (const a of [-0.26, -0.13, 0, 0.13, 0.26]) {
      const dx = Math.cos(this.heading + a), dz = Math.sin(this.heading + a);
      // The four walls.
      for (const [w, d] of [[ROOM_W / 2, dx], [-ROOM_W / 2, dx]] as const) if (Math.abs(d) > 1e-9) { const t = (w - ox) / d; if (t > 0) best = Math.min(best, t); }
      for (const [w, d] of [[ROOM_D / 2, dz], [-ROOM_D / 2, dz]] as const) if (Math.abs(d) > 1e-9) { const t = (w - oz) / d; if (t > 0) best = Math.min(best, t); }
      for (const b of this.boxes) {
        let t0 = 0, t1 = Infinity;
        for (const [o, d, c] of [[ox, dx, b.x], [oz, dz, b.z]] as const) {
          if (Math.abs(d) < 1e-9) {
            if (Math.abs(o - c) > BOX / 2) t0 = Infinity;
            continue;
          }
          const p = (c - BOX / 2 - o) / d, q = (c + BOX / 2 - o) / d;
          t0 = Math.max(t0, Math.min(p, q));
          t1 = Math.min(t1, Math.max(p, q));
        }
        if (t0 <= t1 && t0 > 0) best = Math.min(best, t0);
      }
    }
    return best > 4000 ? Infinity : best;
  }

  // ─── Dragging boxes ─────────────────────────────────────────────────────────

  private floorAt(e: PointerEvent): THREE.Vector3 | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return this.ray.ray.intersectPlane(this.floorPlane, new THREE.Vector3());
  }

  private down(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    const hit = this.ray.intersectObjects(this.boxes.map((b) => b.mesh))[0];
    if (!hit) return;
    this.dragging = this.boxes.find((b) => b.mesh === hit.object) ?? null;
    this.controls.enabled = false;
  }

  private move(e: PointerEvent) {
    if (!this.dragging) return;
    const p = this.floorAt(e);
    if (!p) return;
    const b = this.dragging;
    b.x = Math.max(-ROOM_W / 2 + BOX / 2, Math.min(ROOM_W / 2 - BOX / 2, p.x));
    b.z = Math.max(-ROOM_D / 2 + BOX / 2, Math.min(ROOM_D / 2 - BOX / 2, p.z));
    b.mesh.position.set(b.x, BOX / 2, b.z);
  }

  private up() {
    this.dragging = null;
    this.controls.enabled = true;
  }

  // ─── Showing it ─────────────────────────────────────────────────────────────

  open() {
    if (this.raf) return;
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const w = this.el.clientWidth, h = this.el.clientHeight;
      if (w && h && (this.renderer.domElement.width !== Math.floor(w * this.renderer.getPixelRatio()) || this.renderer.domElement.height !== Math.floor(h * this.renderer.getPixelRatio()))) {
        this.renderer.setSize(w, h);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
      }
      if (this.follow) {
        // Chase camera: behind and above the car.
        const back = new THREE.Vector3(this.x - Math.cos(this.heading) * 650, 520, this.z - Math.sin(this.heading) * 650);
        this.camera.position.lerp(back, 0.08);
        this.controls.target.lerp(new THREE.Vector3(this.x, 60, this.z), 0.15);
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  close() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** Where the car is (for checks). */
  state() {
    return { x: Math.round(this.x), z: Math.round(this.z), heading: Math.round((this.heading * 180) / Math.PI), vl: Math.round(this.vl), vr: Math.round(this.vr), bumped: this.bumped };
  }

  get isOpen() {
    return this.raf !== 0;
  }
}
