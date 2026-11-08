// The test room: a floor with walls and boxes where a two-wheeled robot car
// drives on its own code. The circuit stays on the bench; this room only takes
// the volts across the two gear motors (left = the one on the left of the
// bench) and gives back what the car's ultrasonic sensor hears.
//
// Units are millimetres. The car's origin is the middle of its wheel axle;
// heading 0 looks along +x, and a bigger heading turns it to the right.

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { makeBattery, makeDriver, makeFc, makeF450, makeGear, makeRx, makeSonar, makeUno, type Motor, type Quadframe } from "./parts";
import { QuadFlight, type Arm, type Out, type Sticks } from "./drone";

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
  /** The room's floor and walls (car), and the outdoor field (drone). */
  private indoor: THREE.Object3D[] = [];
  private field = new THREE.Group();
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
  /** "car": the robot car drives on the code; "drone": the quad flies on the keyboard. */
  mode: "car" | "drone" = "car";
  private drone = new THREE.Group();
  private droneFrame: Quadframe | null = null;
  readonly flight = new QuadFlight();
  /** The drone's wiring allows arming (battery, controller power) and the receiver hears the sticks. */
  private canArm = false;
  private hasRc = false;
  private keys = new Set<string>();
  private last = 0;
  /** A line about the drone for the bar above the room. */
  onStatus: (text: string, tone: "ok" | "warn" | "bad") => void = () => {};
  /** Words for the drone's states, in the lab's language. */
  words: Record<string, string> = {};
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
    // The drone flies on the keyboard while the room is open (it takes the keys first).
    window.addEventListener("keydown", (e) => this.key(e, true), true);
    window.addEventListener("keyup", (e) => this.key(e, false), true);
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
    this.indoor.push(floor);
    const wallMat = new THREE.MeshStandardMaterial({ color: "#E9E4DA", roughness: 0.85 });
    for (const [w, d, x, z] of [[ROOM_W + 40, 20, 0, -ROOM_D / 2 - 10], [ROOM_W + 40, 20, 0, ROOM_D / 2 + 10], [20, ROOM_D, -ROOM_W / 2 - 10, 0], [20, ROOM_D, ROOM_W / 2 + 10, 0]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL, d), wallMat);
      m.position.set(x, WALL / 2, z);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      this.indoor.push(m);
    }
    // The drone flies outside: a 40 m grass field with a landing pad and a few cones.
    const grass = document.createElement("canvas");
    grass.width = grass.height = 256;
    const gg = grass.getContext("2d")!;
    gg.fillStyle = "#5E8F3E";
    gg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      gg.fillStyle = Math.random() < 0.5 ? "#6B9C47" : "#527F35";
      gg.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
    }
    const gt = new THREE.CanvasTexture(grass);
    gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
    gt.repeat.set(40, 40);
    gt.colorSpace = THREE.SRGBColorSpace;
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
    lawn.rotation.x = -Math.PI / 2;
    lawn.receiveShadow = true;
    const pad = new THREE.Mesh(new THREE.CircleGeometry(600, 48), new THREE.MeshStandardMaterial({ color: "#E9E4DA", roughness: 0.8 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 2;
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(420, 470, 48), new THREE.MeshBasicMaterial({ color: "#C8312F" }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 3;
    this.field.add(lawn, pad, ring);
    for (const [x, z] of [[4000, 0], [8000, 3000], [3000, -5000], [-4000, 6000], [-7000, -3000]]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(180, 450, 20), new THREE.MeshStandardMaterial({ color: "#F08A24", roughness: 0.6 }));
      cone.position.set(x, 225, z);
      cone.castShadow = true;
      this.field.add(cone);
    }
    this.field.visible = false;
    s.add(this.field);
    const card = new THREE.MeshStandardMaterial({ color: "#C49A6C", roughness: 0.9 });
    for (const [x, z] of [[-150, -350], [450, 250], [750, -450], [-500, 520]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(BOX, BOX, BOX), card);
      m.position.set(x, BOX / 2, z);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      this.indoor.push(m);
      this.boxes.push({ mesh: m, x, z });
    }
    this.buildCar();
    s.add(this.car);
    this.buildDrone();
    s.add(this.drone);
    this.drone.visible = false;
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

  private buildDrone() {
    const f = makeF450();
    this.droneFrame = f;
    const fc = makeFc();
    fc.position.set(8, 97, -6);
    const rx = makeRx();
    rx.position.set(-14, 97, 30);
    const lipo = makeBattery(11.1);
    lipo.rotation.y = Math.PI / 2;
    lipo.position.set(0, 26, 0);
    this.drone.add(f.group, fc, rx, lipo);
    this.drone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.castShadow = true;
    });
    this.flight.reset(0, 0);
  }

  /** Switch between the robot car and the drone. */
  setMode(mode: "car" | "drone") {
    this.mode = mode;
    this.car.visible = mode === "car";
    this.drone.visible = mode === "drone";
    for (const o of this.indoor) o.visible = mode === "car";
    this.field.visible = mode === "drone";
    this.scene.background = new THREE.Color(mode === "drone" ? "#9CC7E8" : "#1A222E");
    if (mode === "drone") this.follow = true;
  }

  /** The quad's wiring, from the bench: which arm each output reaches, and what has power. */
  setQuad(map: Record<Out, Arm | null>, canArm: boolean, hasRc: boolean) {
    this.flight.wiring = map;
    this.canArm = canArm;
    this.hasRc = hasRc;
    if (!canArm && this.flight.armed) this.flight.arm(false);
  }

  private key(e: KeyboardEvent, down: boolean) {
    if (!this.isOpen || this.mode !== "drone") return;
    if ((e.target as HTMLElement)?.closest?.("input, textarea, select")) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!["w", "a", "s", "d", "q", "e", " ", "ArrowUp", "ArrowDown", "r"].includes(k)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (down && !e.repeat && k === " ") this.toggleArm();
    else if (down && !e.repeat && k === "r") this.reset();
    if (down) this.keys.add(k);
    else this.keys.delete(k);
  }

  toggleArm() {
    if (this.flight.armed) return void this.flight.arm(false);
    if (!this.canArm || !this.hasRc) return;
    this.flight.arm(true);
  }

  private sticks(): Sticks {
    const k = this.keys, axis = (a: string, b: string) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0);
    // No receiver signal: a real controller "fails safe" and comes down slowly.
    if (!this.hasRc) return { climb: -0.4, forward: 0, right: 0, turn: 0 };
    return { climb: axis("ArrowUp", "ArrowDown"), forward: axis("w", "s"), right: axis("d", "a"), turn: axis("e", "q") };
  }

  /** Outside, the only things to hit are the cones; past 20 m it has flown away. */
  private droneBlocked = (x: number, y: number, z: number) => {
    if (Math.abs(x) > 19 || Math.abs(z) > 19 || y > 60) return true;
    for (const c of this.field.children) if (c instanceof THREE.Mesh && c.geometry instanceof THREE.ConeGeometry && y < 0.5 && Math.hypot(x - c.position.x / 1000, z - c.position.z / 1000) < 0.35) return true;
    return false;
  };

  private droneStep(dt: number) {
    const f = this.flight;
    for (let t = 0; t < dt; t += 0.005) f.step(Math.min(0.005, dt - t), this.sticks(), this.droneBlocked);
    this.drone.position.set(f.pos.x * 1000, f.pos.y * 1000, f.pos.z * 1000);
    this.drone.quaternion.copy(f.q);
    const rps = (a: Arm) => Math.sqrt(Math.max(0, f.thrust[a]) / 8.5) * 130 * (a === "FL" || a === "RR" ? -1 : 1);
    this.droneFrame?.setSpins([rps("FR"), rps("FL"), rps("RL"), rps("RR")]);
    const w = this.words;
    const alt = `${(f.pos.y).toFixed(1)} m`;
    if (f.state === "crashed") this.onStatus(w.crashed ?? "Crashed", "bad");
    else if (!this.canArm) this.onStatus(w.noPower ?? "No power", "warn");
    else if (!this.hasRc) this.onStatus(w.noRc ?? "No radio", "warn");
    else if (!f.armed) this.onStatus(w.disarmed ?? "Disarmed", "warn");
    else this.onStatus(`${f.state === "flying" ? w.flying ?? "Flying" : w.armed ?? "Armed"} · ${alt}`, "ok");
  }

  /** Prop speeds for the bench's copy of the frame (turns per second, FR FL RL RR). */
  droneSpins(): [number, number, number, number] {
    const f = this.flight, r = (a: Arm) => Math.sqrt(Math.max(0, f.thrust[a]) / 8.5) * 130 * (a === "FL" || a === "RR" ? -1 : 1);
    return [r("FR"), r("FL"), r("RL"), r("RR")];
  }

  private place() {
    this.car.position.set(this.x, 0, this.z);
    this.car.rotation.y = -this.heading;
  }

  /** Put the car back where it started, stopped. */
  reset() {
    this.flight.reset(0, 0);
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
      const now = performance.now();
      const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
      this.last = now;
      if (this.mode === "drone") {
        this.droneStep(dt);
        if (this.follow) {
          const f = this.flight, h = f.attitude().heading, p = this.drone.position;
          this.camera.position.lerp(new THREE.Vector3(p.x - Math.cos(h) * 1300, p.y + 750, p.z - Math.sin(h) * 1300), 0.06);
          this.controls.target.lerp(new THREE.Vector3(p.x, p.y + 80, p.z), 0.15);
        }
      } else if (this.follow) {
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
    this.last = 0;
    this.keys.clear();
  }

  /** Where the car is (for checks). */
  state() {
    return { x: Math.round(this.x), z: Math.round(this.z), heading: Math.round((this.heading * 180) / Math.PI), vl: Math.round(this.vl), vr: Math.round(this.vr), bumped: this.bumped };
  }

  get isOpen() {
    return this.raf !== 0;
  }
}
