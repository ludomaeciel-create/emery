// The test room: places where what you built on the bench is tried out.
//   car   — a floor with walls and boxes where a two-wheeled robot car drives
//           on its own code (the volts across its two gear motors move it, and
//           its ultrasonic sensor hears the walls and boxes).
//   drone — an outdoor field with trees, a shed and race gates, where the quad
//           flies on the keyboard through its real flight controller.
//   radar — an outpost yard where the sonar turret sweeps, and you move things in front
//           of it (a ball, a crate, a cardboard person, an RC car, two drones)
//           and watch them appear on the radar screen.
// The circuit stays on the bench; the room only takes what the parts do.
//
// Units are millimetres. Heading 0 looks along +x, a bigger heading turns right (+z).

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { makeBattery, makeBlock, makeDriver, makeFc, makeF450, makeGear, makeRx, makeSonar, canvasTex, makeTurret, makeUno, std, type Motor, type Quadframe, type Servo } from "./parts";
import { QuadFlight, type Arm, type Out, type Sticks } from "./drone";
import { GATE_BAR, GATE_BOTTOM, GATE_H, GATE_W, groundTexture, makeBall, makeFence, makeFpvDrone, makeGate, makeMiniDrone, makeSandbag, makeShed, makeStandee, makeToyCar, makeTree, type Gate, type MiniDrone } from "./scenery";

const ROOM_W = 2400, ROOM_D = 1600, WALL = 160;
const BOX = 150; // the boxes are 15 cm cubes
const TRACK = 156; // wheel to wheel
const BODY_R = 100; // the car seen from above, as a circle around its middle
const BODY_X = 45; // where that middle is, ahead of the axle
const EYE_X = 150; // where the sensor's eyes are, ahead of the axle
/** A TT gear motor on 4 × AA through an L298N: about 680 mm/s at 6 V across it. */
const MM_PER_S_PER_VOLT = 680 / 6;

// The radar yard: an outpost with the turret on a concrete pad behind sandbags,
// looking out over open ground. An HC-SR04 hears up to about 4 m, so that is
// the yard's depth; past it nothing comes back.
const AX0 = -1200, AX1 = 6500, AZ = 4500;
const TUR_X = 0, TUR_Z = 0, STAND_H = 60;
/** Height of the sensor's eyes above the floor, and how wide its sound spreads (up and down, each way). */
const EYE_H = STAND_H + 35, SPREAD = Math.tan((15 * Math.PI) / 180);

export type RoomMode = "car" | "drone" | "radar";

/** A distance label painted on the ground. */
const canvasLabel = (text: string) =>
  canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = "rgba(20, 40, 28, 0.55)";
    c.beginPath();
    c.roundRect(8, 24, w - 16, h - 48, 30);
    c.fill();
    c.fillStyle = "#BFF5D2";
    c.font = "bold 60px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, w / 2, h / 2 + 2);
  });
/** orbit: turn around it with the mouse · chase: behind it · fpv: from its own eyes · top: from above. */
export type CamMode = "orbit" | "chase" | "fpv" | "top";
export const CAMS: CamMode[] = ["orbit", "chase", "fpv", "top"];

interface Box {
  mesh: THREE.Object3D;
  x: number;
  z: number;
}

/** Something on the radar room's floor: a circle seen from above, from y0 to y1 high. */
interface Thing {
  name: string;
  /** Where it starts (Put things back). */
  home: [number, number];
  /** It walks, drives or flies toward the turret when you press Approach, at this many mm/s. */
  speed?: number;
  /** How close to the turret it comes, mm. */
  stop?: number;
  /** A drone's flying height, mm. */
  hover?: number;
  /** The direction its model faces: 0 = +x, π = −x. */
  face?: number;
  props?: MiniDrone;
  group: THREE.Object3D;
  x: number;
  z: number;
  r: number;
  y0: number;
  y1: number;
  /** Too small to send back much sound: only seen up close, straight ahead. */
  small?: boolean;
}

interface GateAt {
  gate: Gate;
  /** Middle, metres; the way through (n) and across (u). */
  x: number;
  z: number;
  nx: number;
  nz: number;
}

/** A simple solid in the drone field, metres: an upright cylinder or a box. */
type Solid = { kind: "cyl"; x: number; z: number; r: number; y0: number; y1: number } | { kind: "box"; x0: number; x1: number; z0: number; z1: number; y1: number };

export class TestRoom {
  readonly el: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private sun!: THREE.DirectionalLight;
  private car = new THREE.Group();
  private wheels: Motor[] = [];
  private boxes: Box[] = [];
  /** The room's floor and walls (car), the outdoor field (drone), the radar room. */
  private indoor: THREE.Object3D[] = [];
  private field = new THREE.Group();
  private radarRoom = new THREE.Group();
  private raf = 0;
  private x = -700;
  private z = 300;
  private heading = -0.35;
  private vl = 0; // wheel speeds now, mm/s (they lag the volts a little)
  private vr = 0;
  private targetL = 0;
  private targetR = 0;
  private dragging: { set: (x: number, z: number) => void; thing?: Thing } | null = null;
  private ray = new THREE.Raycaster();
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  mode: RoomMode = "car";
  cam: CamMode = "orbit";
  /** The camera changed (keys 1–4): for the buttons above the room. */
  onCam: (cam: CamMode) => void = () => {};
  private lastFocus = new THREE.Vector3();
  /** Jump straight to the new camera on the first frame after switching, then glide. */
  private snap = true;
  // ─ Drone ─
  private drone = new THREE.Group();
  private droneFrame: Quadframe | null = null;
  private blob!: THREE.Mesh;
  readonly flight = new QuadFlight();
  /** The drone's wiring allows arming (battery, controller power) and the receiver hears the sticks. */
  private canArm = false;
  private hasRc = false;
  private keys = new Set<string>();
  private last = 0;
  private gates: GateAt[] = [];
  private solids: Solid[] = [];
  /** The race: the gate to fly through next, when the lap began, the lap times. */
  private nextGate = 0;
  private lapStart: number | null = null;
  private clock = 0;
  private lastLap: number | null = null;
  private bestLap: number | null = null;
  // ─ Radar ─
  private turret: Servo | null = null;
  private turretAngle = 90;
  private things: Thing[] = [];
  private beam = new THREE.Group();
  private beamFan!: THREE.Mesh;
  private beamMat = new THREE.MeshBasicMaterial({ color: "#3FD07A", transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
  private seenMark!: THREE.Mesh;
  /** The movers (the person, the RC car, the drones) come toward the turret. */
  approach = false;
  private radarT = 0;
  /** A line for the bar above the room. */
  onStatus: (text: string, tone: "ok" | "warn" | "bad") => void = () => {};
  /** Words for the states, in the lab's language. */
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
    this.camera = new THREE.PerspectiveCamera(42, 1, 10, 60000);
    this.camera.position.set(-1250, 1050, 1350);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(-250, 0, 100);
    this.controls.maxPolarAngle = Math.PI / 2.1;
    this.controls.minDistance = 150;
    this.controls.maxDistance = 9000;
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
    this.sun = sun;
    sun.position.set(-900, 2400, 1300);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -1500, right: 1500, top: 1100, bottom: -1100, near: 100, far: 9000 });
    s.add(sun, sun.target);
    this.buildCarRoom();
    this.buildField();
    this.buildRadarRoom();
    this.buildCar();
    s.add(this.car);
    this.buildDrone();
    s.add(this.drone);
    this.drone.visible = false;
  }

  private buildCarRoom() {
    const s = this.scene;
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
    const card = new THREE.MeshStandardMaterial({ color: "#C49A6C", roughness: 0.9 });
    for (const [x, z] of [[-150, -350], [450, 250], [750, -450], [-500, 520]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(BOX, BOX, BOX), card);
      m.position.set(x, BOX / 2, z);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      this.indoor.push(m);
      this.boxes.push({ mesh: m, x, z });
    }
  }

  // ─── The drone field ────────────────────────────────────────────────────────

  private buildField() {
    // A 40 m grass field with a landing pad, trees, a shed and five race gates.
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
    gt.repeat.set(80, 80);
    gt.colorSpace = THREE.SRGBColorSpace;
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(80000, 80000), new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }));
    lawn.rotation.x = -Math.PI / 2;
    lawn.receiveShadow = true;
    const pad = new THREE.Mesh(new THREE.CircleGeometry(600, 48), new THREE.MeshStandardMaterial({ color: "#E9E4DA", roughness: 0.8 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 2;
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(420, 470, 48), new THREE.MeshBasicMaterial({ color: "#C8312F" }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 3;
    const h = new THREE.Mesh(new THREE.PlaneGeometry(260, 60), new THREE.MeshBasicMaterial({ color: "#C8312F" }));
    h.rotation.x = -Math.PI / 2;
    h.position.y = 3;
    const h2 = h.clone();
    h2.rotation.z = Math.PI / 2;
    h2.scale.set(1.2, 1, 1);
    this.field.add(lawn, pad, ring, h, h2);
    // A mown race track: the gates sit on an oval loop around a tree.
    const cx = 8, cz = 0, a = 9, b = 6.5;
    const track = new THREE.Mesh(new THREE.RingGeometry(0.93, 1.07, 96), new THREE.MeshStandardMaterial({ color: "#7DAA55", roughness: 1 }));
    track.rotation.x = -Math.PI / 2;
    track.scale.set(a * 1000, b * 1000, 1);
    track.position.set(cx * 1000, 1, cz * 1000);
    track.receiveShadow = true;
    this.field.add(track);
    for (let k = 0; k < 5; k++) {
      const t = Math.PI + 0.75 + (k * 2 * Math.PI) / 5;
      const x = cx + a * Math.cos(t), z = cz + b * Math.sin(t);
      const tx = -a * Math.sin(t), tz = b * Math.cos(t), tl = Math.hypot(tx, tz);
      const gate = makeGate(k + 1);
      gate.group.position.set(x * 1000, 0, z * 1000);
      gate.group.rotation.y = -Math.atan2(tz, tx);
      this.field.add(gate.group);
      this.gates.push({ gate, x, z, nx: tx / tl, nz: tz / tl });
    }
    // Trees: one in the middle of the loop, others around the field.
    for (const [x, z, sc] of [[8, 0, 1], [-6, 8, 1.1], [-8, -6, 0.9], [21, 9, 1.2], [22, -8, 1], [12, 13, 0.95], [3, -12, 1.1], [-13, 1, 1]]) {
      const tree = makeTree(sc);
      tree.position.set(x * 1000, 0, z * 1000);
      tree.rotation.y = x * 1.7;
      this.field.add(tree);
      this.solids.push({ kind: "cyl", x, z, r: 0.3 * sc, y0: 0, y1: 2.3 * sc });
      this.solids.push({ kind: "cyl", x, z, r: 1.15 * sc, y0: 1.4 * sc, y1: 5.2 * sc });
    }
    const shed = makeShed();
    shed.position.set(-7000, 0, -12500);
    this.field.add(shed);
    this.solids.push({ kind: "box", x0: -9.1, x1: -4.9, z0: -14.1, z1: -10.9, y1: 3.7 });
    // Cones by the pad, and a far ring of trees so the field has an edge.
    for (const [x, z] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(150, 400, 20), new THREE.MeshStandardMaterial({ color: "#F08A24", roughness: 0.6 }));
      cone.position.set(x * 1000, 200, z * 1000);
      cone.castShadow = true;
      this.field.add(cone);
      this.solids.push({ kind: "cyl", x, z, r: 0.25, y0: 0, y1: 0.45 });
    }
    for (let i = 0; i < 46; i++) {
      const ang = (i / 46) * Math.PI * 2, r = 27000 + ((i * 3779) % 6000);
      const tree = makeTree(1.2 + ((i * 7) % 5) / 6);
      tree.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
      tree.traverse((o) => ((o as THREE.Mesh).castShadow = false));
      this.field.add(tree);
    }
    // The drone's shadow, a soft spot under it, so you can judge its height.
    const spot = document.createElement("canvas");
    spot.width = spot.height = 64;
    const sg = spot.getContext("2d")!;
    const grad = sg.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    sg.fillStyle = grad;
    sg.fillRect(0, 0, 64, 64);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(spot), transparent: true, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.position.y = 6;
    this.field.add(this.blob);
    this.field.visible = false;
    this.scene.add(this.field);
  }

  // ─── The radar room ─────────────────────────────────────────────────────────

  private buildRadarRoom() {
    const g = this.radarRoom;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshStandardMaterial({ map: groundTexture(60), roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    g.add(ground);
    // The concrete pad under the turret.
    const pad = new THREE.Mesh(new THREE.BoxGeometry(2400, 40, 2400), std("#A9ABA8", { roughness: 0.95 }));
    pad.position.set(TUR_X - 300, -18, TUR_Z);
    pad.receiveShadow = true;
    g.add(pad);
    // Distance marks on the ground, every 50 cm out to the sensor's 4 m, with a label each metre.
    for (let cm = 50; cm <= 400; cm += 50) {
      const metre = cm % 100 === 0;
      const ring = new THREE.Mesh(new THREE.RingGeometry(cm * 10 - (metre ? 8 : 4), cm * 10 + (metre ? 8 : 4), 128, 1, -Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ color: "#3FD07A", transparent: true, opacity: metre ? 0.55 : 0.3 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(TUR_X, 3, TUR_Z);
      g.add(ring);
      if (metre) {
        const tex = canvasLabel(`${cm / 100} m`);
        const label = new THREE.Mesh(new THREE.PlaneGeometry(360, 180), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
        // Flat on the ground, read from the turret: the letters' "up" points away from it.
        label.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
        label.position.set(TUR_X + cm * 10 + 140, 4, TUR_Z);
        g.add(label);
      }
    }
    // Sandbags in an arc behind the turret, three rows.
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 9; i++) {
        const th = Math.PI * 0.55 + ((i + (row % 2) * 0.5) / 8.5) * Math.PI * 0.9, r = 1150;
        const bag = makeSandbag();
        bag.position.set(TUR_X + Math.cos(th) * r, 60 + row * 125, TUR_Z + Math.sin(th) * r);
        bag.rotation.y = -Math.atan2(Math.cos(th), -Math.sin(th));
        g.add(bag);
      }
    // A fence round the yard, a guard hut behind, trees beyond.
    g.add(makeFence(7000, -5200, 7000, 5200), makeFence(-3500, -5200, 7000, -5200), makeFence(-3500, 5200, 7000, 5200));
    const hut = makeShed();
    hut.position.set(-3200, 0, -3400);
    hut.rotation.y = Math.PI / 2;
    g.add(hut);
    for (let i = 0; i < 14; i++) {
      const tree = makeTree(1 + (i % 3) * 0.2);
      tree.position.set(9500 + (i % 4) * 1800, 0, -11000 + i * 1700);
      g.add(tree);
    }
    // The turret on a small stand.
    const stand = new THREE.Mesh(new THREE.BoxGeometry(90, STAND_H, 90), std("#2B2F35", { roughness: 0.6 }));
    stand.position.set(TUR_X, STAND_H / 2, TUR_Z);
    stand.castShadow = stand.receiveShadow = true;
    g.add(stand);
    const t = makeTurret();
    // The turret looks along its −z at 90°: turn it to look along +x.
    t.group.rotation.y = -Math.PI / 2;
    t.group.position.set(TUR_X, STAND_H, TUR_Z);
    t.setAngle(90);
    g.add(t.group);
    this.turret = t;
    // The sound beam: a fan that turns with the sensor, as long as the echo.
    this.beamFan = new THREE.Mesh(new THREE.CircleGeometry(1, 24, -0.13, 0.26), this.beamMat);
    this.beamFan.rotation.x = -Math.PI / 2;
    this.beam.add(this.beamFan);
    this.beam.position.set(TUR_X, EYE_H, TUR_Z);
    g.add(this.beam);
    this.seenMark = new THREE.Mesh(new THREE.RingGeometry(1, 1.12, 48), new THREE.MeshBasicMaterial({ color: "#3FD07A", transparent: true, opacity: 0.9, depthWrite: false }));
    this.seenMark.rotation.x = -Math.PI / 2;
    this.seenMark.position.y = 5;
    this.seenMark.visible = false;
    g.add(this.seenMark);
    // Things to move in front of it. The movers start out past 2.5 m.
    const add = (name: string, group: THREE.Object3D, x: number, z: number, r: number, y0: number, y1: number, o: Partial<Thing> = {}) => {
      group.position.set(x, 0, z);
      g.add(group);
      const th: Thing = { name, group, x, z, r, y0, y1, home: [x, z], ...o };
      this.things.push(th);
      this.face(th);
    };
    add("ball", makeBall(), 1500, 900, 110, 0, 220);
    const crate = makeBlock();
    crate.scale.setScalar(6);
    add("box", crate, 1900, -700, 130, 0, 240);
    add("person", makeStandee(), 3400, 2600, 190, 0, 1700, { speed: 350, face: Math.PI, stop: 900 });
    add("car", makeToyCar(), 2800, -2400, 150, 0, 150, { speed: 450, face: 0, stop: 650 });
    const mini = makeMiniDrone();
    add("drone", mini.group, 3200, 1500, 130, 140, 190, { speed: 400, hover: 165, face: 0, props: mini, stop: 480 });
    const fpv = makeFpvDrone();
    add("fpv", fpv.group, 3700, -1200, 130, 190, 260, { speed: 750, hover: 220, face: 0, props: fpv, stop: 320 });
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && o !== ground && o !== pad) (o as THREE.Mesh).castShadow = true;
    });
    g.visible = false;
    this.scene.add(g);
  }

  /** Turn a mover to face the turret. */
  private face(t: Thing) {
    if (t.face === undefined) return;
    const h = Math.atan2(TUR_Z - t.z, TUR_X - t.x);
    t.group.rotation.y = -(h - t.face);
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

  /** Switch between the robot car, the drone and the radar. */
  setMode(mode: RoomMode) {
    const changed = mode !== this.mode;
    this.mode = mode;
    this.car.visible = mode === "car";
    this.drone.visible = mode === "drone";
    for (const o of this.indoor) o.visible = mode === "car";
    this.field.visible = mode === "drone";
    this.radarRoom.visible = mode === "radar";
    const outside = mode !== "car";
    this.scene.background = new THREE.Color(outside ? "#9CC7E8" : "#1A222E");
    this.scene.fog = outside ? new THREE.Fog("#9CC7E8", 18000, 42000) : null;
    const sc = this.sun.shadow.camera;
    if (mode === "drone") Object.assign(sc, { left: -6000, right: 6000, top: 6000, bottom: -6000 });
    else if (mode === "radar") Object.assign(sc, { left: -6000, right: 6000, top: 6000, bottom: -6000 });
    else Object.assign(sc, { left: -1500, right: 1500, top: 1100, bottom: -1100 });
    sc.updateProjectionMatrix();
    if (mode === "radar") {
      this.sun.position.set(-2000, 7000, 3000);
      this.sun.target.position.set(2000, 0, 0);
    } else {
      this.sun.position.set(-900, 2400, 1300);
      this.sun.target.position.set(0, 0, 0);
    }
    if (changed || !this.last) this.setCam(mode === "drone" ? "chase" : "orbit", true);
  }

  // ─── Cameras ────────────────────────────────────────────────────────────────

  /** Where the camera looks: the car, the drone, or the middle of the radar room. */
  private focus(): THREE.Vector3 {
    if (this.mode === "drone") return this.drone.position.clone().add(new THREE.Vector3(0, 80, 0));
    if (this.mode === "radar") return new THREE.Vector3(1600, 100, 0);
    return new THREE.Vector3(this.x, 60, this.z);
  }

  /** orbit · chase · fpv · top. `home` puts the orbit camera back to a good first view. */
  setCam(cam: CamMode, home = false) {
    this.cam = cam;
    this.controls.enabled = cam === "orbit";
    const f = this.focus();
    if (cam === "orbit") {
      const off = this.mode === "drone" ? new THREE.Vector3(-2600, 1500, 2600) : this.mode === "radar" ? new THREE.Vector3(-1500, 1500, 1500) : new THREE.Vector3(-1000, 1050, 1250);
      if (home || this.camera.position.distanceTo(f) > 8000 || this.camera.position.distanceTo(f) < 200) {
        this.camera.position.copy(f).add(off);
        if (this.mode === "car") this.camera.position.set(-1250, 1050, 1350);
        if (this.mode === "radar") this.camera.position.set(-2300, 2600, 2600);
      }
      this.controls.target.copy(this.mode === "car" && home ? new THREE.Vector3(-250, 0, 100) : f);
      this.camera.up.set(0, 1, 0);
    }
    this.lastFocus.copy(f);
    this.snap = true;
    this.onCam(cam);
  }

  private cameraStep() {
    const f = this.focus();
    const cam = this.camera;
    const k = this.snap ? 1 : 0.1;
    this.snap = false;
    if (this.cam === "orbit") {
      // Turn around it with the mouse; the camera comes along when it moves.
      const d = f.clone().sub(this.lastFocus);
      cam.position.add(d);
      this.controls.target.add(d);
      this.controls.update();
    } else if (this.cam === "chase") {
      if (this.mode === "drone") {
        const h = this.flight.attitude().heading, p = this.drone.position;
        cam.position.lerp(new THREE.Vector3(p.x - Math.cos(h) * 1500, p.y + 800, p.z - Math.sin(h) * 1500), k * 0.8);
        cam.lookAt(p.x + Math.cos(h) * 600, p.y + 100, p.z + Math.sin(h) * 600);
      } else if (this.mode === "radar") {
        // Behind the turret, looking where it looks.
        cam.position.lerp(new THREE.Vector3(TUR_X - 900, 650, TUR_Z), k);
        cam.lookAt(TUR_X + 2000, 60, TUR_Z);
      } else {
        const back = new THREE.Vector3(this.x - Math.cos(this.heading) * 650, 420, this.z - Math.sin(this.heading) * 650);
        cam.position.lerp(back, k);
        cam.lookAt(this.x + Math.cos(this.heading) * 300, 40, this.z + Math.sin(this.heading) * 300);
      }
    } else if (this.cam === "fpv") {
      if (this.mode === "drone") {
        // A racing drone's camera: on the nose, tilted up 20°.
        const q = this.flight.q;
        cam.position.copy(this.drone.position).add(new THREE.Vector3(210, 120, 0).applyQuaternion(q));
        cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0))).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, 0)));
      } else if (this.mode === "radar") {
        // From the sensor's eyes, turning with the servo.
        const [dx, dz] = this.beamDir();
        cam.position.set(TUR_X + dx * 40, EYE_H + 25, TUR_Z + dz * 40);
        cam.lookAt(TUR_X + dx * 3000, EYE_H - 20, TUR_Z + dz * 3000);
      } else {
        const h = this.heading, ex = this.x + Math.cos(h) * (EYE_X + 25), ez = this.z + Math.sin(h) * (EYE_X + 25);
        cam.position.set(ex, 95, ez);
        cam.lookAt(ex + Math.cos(h) * 1000, 50, ez + Math.sin(h) * 1000);
      }
    } else {
      // Straight down from above, +x to the right (the rooms are wider than deep).
      const hgt = this.mode === "drone" ? this.drone.position.y + 9000 : this.mode === "radar" ? 7500 : 2350;
      const c = this.mode === "radar" ? new THREE.Vector3(2200, 0, 0) : this.mode === "car" ? new THREE.Vector3(0, 0, 0) : f;
      cam.position.lerp(new THREE.Vector3(c.x, hgt, c.z + 1), Math.min(1, k * 1.5));
      cam.up.set(0, 0, -1);
      cam.lookAt(c.x, 0, c.z);
      cam.up.set(0, 1, 0);
    }
    this.lastFocus.copy(f);
  }

  // ─── Keys ───────────────────────────────────────────────────────────────────

  private key(e: KeyboardEvent, down: boolean) {
    if (!this.isOpen) return;
    if ((e.target as HTMLElement)?.closest?.("input, textarea, select")) return;
    // 1–4: the cameras, in every room.
    if (["1", "2", "3", "4"].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (down) this.setCam(CAMS[Number(e.key) - 1]);
      return;
    }
    if (this.mode !== "drone") return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!["w", "a", "s", "d", "q", "e", " ", "ArrowUp", "ArrowDown", "r"].includes(k)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (down && !e.repeat && k === " ") this.toggleArm();
    else if (down && !e.repeat && k === "r") this.reset();
    if (down) this.keys.add(k);
    else this.keys.delete(k);
  }

  // ─── The drone ──────────────────────────────────────────────────────────────

  /** The quad's wiring, from the bench: which arm each output reaches, and what has power. */
  setQuad(map: Record<Out, Arm | null>, canArm: boolean, hasRc: boolean) {
    this.flight.wiring = map;
    this.canArm = canArm;
    this.hasRc = hasRc;
    if (!canArm && this.flight.armed) this.flight.arm(false);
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

  /** Is this point (metres) inside a tree, the shed, a cone or a gate's frame? Past 19 m it has flown away. */
  private droneBlocked = (x: number, y: number, z: number) => {
    if (Math.abs(x) > 19 || Math.abs(z) > 19 || y > 60) return true;
    const m = 0.2; // the props stick out about this far
    for (const s of this.solids) {
      if (s.kind === "cyl") {
        if (y > s.y0 - m && y < s.y1 + m && Math.hypot(x - s.x, z - s.z) < s.r + m) return true;
      } else if (x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m && y < s.y1 + m) return true;
    }
    // A gate: the frame and its two legs. Its opening and the space under it are free.
    const W = GATE_W / 2000, B = GATE_BAR / 1000, bot = GATE_BOTTOM / 1000, top = bot + GATE_H / 1000;
    for (const g of this.gates) {
      const along = (x - g.x) * g.nx + (z - g.z) * g.nz;
      if (Math.abs(along) > B / 2 + m) continue;
      const side = Math.abs((x - g.x) * -g.nz + (z - g.z) * g.nx);
      const inSide = side > W - m && side < W + B + m;
      if (inSide && y < top + B + m) return true; // a side bar or a leg
      if (side < W + B + m && ((y > top - m && y < top + B + m) || (y > bot - B - m && y < bot + m))) return true; // top or bottom bar
    }
    return false;
  };

  /** Did the drone go through a gate between `a` and `b` (metres)? */
  private gateCrossed(a: THREE.Vector3, b: THREE.Vector3): number {
    const W = GATE_W / 2000, bot = GATE_BOTTOM / 1000, top = bot + GATE_H / 1000;
    for (const [i, g] of this.gates.entries()) {
      const s0 = (a.x - g.x) * g.nx + (a.z - g.z) * g.nz, s1 = (b.x - g.x) * g.nx + (b.z - g.z) * g.nz;
      if (s0 === s1 || Math.sign(s0) === Math.sign(s1)) continue;
      const t = s0 / (s0 - s1), p = a.clone().lerp(b, t);
      const side = Math.abs((p.x - g.x) * -g.nz + (p.z - g.z) * g.nx);
      if (side < W && p.y > bot && p.y < top) return i;
    }
    return -1;
  }

  private showGates() {
    for (const [i, g] of this.gates.entries()) g.gate.setState(i === this.nextGate ? "next" : i < this.nextGate ? "done" : "later");
  }

  private droneStep(dt: number) {
    const f = this.flight;
    this.clock += dt;
    for (let t = 0; t < dt; t += 0.005) {
      const before = f.pos.clone();
      f.step(Math.min(0.005, dt - t), this.sticks(), this.droneBlocked);
      const g = f.state === "flying" ? this.gateCrossed(before, f.pos) : -1;
      if (g >= 0 && g === this.nextGate) {
        if (g === 0) this.lapStart = this.clock;
        this.nextGate++;
        if (this.nextGate === this.gates.length) {
          this.lastLap = this.lapStart === null ? null : this.clock - this.lapStart;
          if (this.lastLap !== null && (this.bestLap === null || this.lastLap < this.bestLap)) this.bestLap = this.lastLap;
          this.nextGate = 0;
          this.lapStart = null;
        }
        this.showGates();
      }
    }
    if (f.state === "crashed" && this.lapStart !== null) {
      this.lapStart = null;
      this.nextGate = 0;
      this.showGates();
    }
    const p = this.drone.position.set(f.pos.x * 1000, f.pos.y * 1000, f.pos.z * 1000);
    this.drone.quaternion.copy(f.q);
    this.blob.position.set(p.x, 6, p.z);
    const k = Math.min(1, p.y / 8000);
    this.blob.scale.setScalar(1 + k * 1.5);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = 1 - k * 0.85;
    // The sun's shadows follow the drone around the field.
    this.sun.target.position.set(p.x, 0, p.z);
    this.sun.position.set(p.x - 3000, 8000, p.z + 4000);
    const rps = (a: Arm) => Math.sqrt(Math.max(0, f.thrust[a]) / 8.5) * 130 * (a === "FL" || a === "RR" ? -1 : 1);
    this.droneFrame?.setSpins([rps("FR"), rps("FL"), rps("RL"), rps("RR")]);
    const w = this.words;
    const race = this.lapStart !== null
      ? ` · ${w.gate ?? "Gate"} ${this.nextGate + 1}/${this.gates.length} · ${(this.clock - this.lapStart).toFixed(1)} s`
      : this.lastLap !== null
        ? ` · ${w.lap ?? "Lap"} ${this.lastLap.toFixed(1)} s (${w.best ?? "best"} ${this.bestLap!.toFixed(1)} s)`
        : "";
    if (f.state === "crashed") this.onStatus(w.crashed ?? "Crashed", "bad");
    else if (!this.canArm) this.onStatus(w.noPower ?? "No power", "warn");
    else if (!this.hasRc) this.onStatus(w.noRc ?? "No radio", "warn");
    else if (!f.armed) this.onStatus((w.disarmed ?? "Disarmed") + race, "warn");
    else this.onStatus(`${f.state === "flying" ? w.flying ?? "Flying" : w.armed ?? "Armed"} · ${f.pos.y.toFixed(1)} m${race}`, "ok");
  }

  /** Prop speeds for the bench's copy of the frame (turns per second, FR FL RL RR). */
  droneSpins(): [number, number, number, number] {
    const f = this.flight, r = (a: Arm) => Math.sqrt(Math.max(0, f.thrust[a]) / 8.5) * 130 * (a === "FL" || a === "RR" ? -1 : 1);
    return [r("FR"), r("FL"), r("RL"), r("RR")];
  }

  /** The race gates (metres), for checks. */
  gateList() {
    return this.gates.map((g) => ({ x: g.x, z: g.z, nx: g.nx, nz: g.nz }));
  }

  raceState() {
    return { next: this.nextGate, lapRunning: this.lapStart !== null, last: this.lastLap, best: this.bestLap };
  }

  // ─── The car ────────────────────────────────────────────────────────────────

  private place() {
    this.car.position.set(this.x, 0, this.z);
    this.car.rotation.y = -this.heading;
  }

  /** Put things back where they started: the car, the drone (and the race), the radar room's things. */
  reset() {
    this.flight.reset(0, 0);
    this.nextGate = 0;
    this.lapStart = null;
    this.showGates();
    this.x = -700;
    this.z = 300;
    this.heading = -0.35;
    this.vl = this.vr = 0;
    this.place();
    if (this.mode === "radar") {
      for (const t of this.things) this.moveThing(t.name, ...t.home);
      this.approach = false;
    }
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

  // ─── The radar ──────────────────────────────────────────────────────────────

  /** The servo's angle (0° looks right, 90° straight ahead, 180° left), from the code. */
  setRadarAngle(deg: number) {
    this.turretAngle = deg;
    this.turret?.setAngle(deg);
  }

  private beamDir(): [number, number] {
    const a = (this.turretAngle * Math.PI) / 180;
    return [Math.sin(a), Math.cos(a)];
  }

  /** What the turret's sensor hears back, in mm (Infinity: nothing within 4 m); `seen` is what answered. */
  private echo(): { mm: number; seen: Thing | null } {
    const [bx, bz] = this.beamDir();
    const ox = TUR_X + bx * 20, oz = TUR_Z + bz * 20;
    let best = Infinity, seen: Thing | null = null;
    // An HC-SR04 hears about 15° wide (its datasheet): five rays across that.
    for (const a of [-0.13, -0.065, 0, 0.065, 0.13]) {
      const c = Math.cos(a), s = Math.sin(a), dx = bx * c - bz * s, dz = bx * s + bz * c;
      for (const th of this.things) {
        const fx = th.x - ox, fz = th.z - oz, along = fx * dx + fz * dz;
        const near2 = fx * fx + fz * fz;
        // Pushed right up against the sensor: the shortest echo it can measure, 2 cm.
        let t: number;
        if (near2 <= th.r * th.r) t = 20;
        else {
          if (along <= 0) continue;
          const side2 = near2 - along * along;
          if (side2 > th.r * th.r) continue;
          t = Math.max(20, along - Math.sqrt(th.r * th.r - side2));
        }
        if (t >= best) continue;
        // The sound spreads up and down as it goes: does it reach that high (or that low)?
        if (th.y1 < EYE_H - SPREAD * t || th.y0 > EYE_H + SPREAD * t) continue;
        best = t;
        seen = th;
      }
    }
    return { mm: best > 4000 ? Infinity : best, seen };
  }

  radarMm(): number {
    return this.echo().mm;
  }

  /** Where the things are (for checks). */
  thingList() {
    return this.things.map((t) => ({ name: t.name, x: Math.round(t.x), z: Math.round(t.z) }));
  }

  /** Move a thing (for checks and dragging), kept in the yard and off the turret. */
  moveThing(name: string, x: number, z: number) {
    const t = this.things.find((t) => t.name === name);
    if (!t) return;
    x = Math.max(AX0 + t.r, Math.min(AX1 - t.r, x));
    z = Math.max(-AZ + t.r, Math.min(AZ - t.r, z));
    const d = Math.hypot(x - TUR_X, z - TUR_Z), min = t.r + 60;
    if (d < min) {
      x = TUR_X + ((x - TUR_X) / (d || 1)) * min;
      z = TUR_Z + ((z - TUR_Z) / (d || 1)) * min;
    }
    t.x = x;
    t.z = z;
    t.group.position.set(t.x, t.group.position.y, t.z);
    this.face(t);
  }

  private radarStep(dt: number) {
    this.radarT += dt;
    for (const [i, t] of this.things.entries()) {
      t.props?.spin(dt);
      if (t.hover !== undefined) {
        const y = t.hover + Math.sin(this.radarT * 2.1 + i) * 12;
        t.y0 = y - 25;
        t.y1 = y + 40;
        t.group.position.y = y;
      }
      // Approach: straight for the turret (the drones weave a little), stopping just short of it.
      if (!this.approach || !t.speed || this.dragging?.thing === t) continue;
      const dx = TUR_X - t.x, dz = TUR_Z - t.z, d = Math.hypot(dx, dz), stop = t.stop ?? t.r + 250;
      if (d <= stop) continue;
      let h = Math.atan2(dz, dx);
      if (t.hover !== undefined) h += Math.sin(this.radarT * 1.7 + i * 2) * 0.35;
      const step = Math.min(t.speed * dt, d - stop);
      // Don't walk (or fly) into another thing at the same height: step round it.
      for (const turn of [0, 0.9, -0.9, 1.6, -1.6]) {
        const nx = t.x + Math.cos(h + turn) * step, nz = t.z + Math.sin(h + turn) * step;
        const blocked = this.things.some((o) => o !== t && (o.hover !== undefined) === (t.hover !== undefined) && Math.hypot(o.x - nx, o.z - nz) < o.r + t.r && Math.hypot(o.x - nx, o.z - nz) < Math.hypot(o.x - t.x, o.z - t.z));
        if (blocked) continue;
        this.moveThing(t.name, nx, nz);
        break;
      }
    }
    const [bx, bz] = this.beamDir();
    const { mm, seen } = this.echo();
    const len = Math.min(mm, 4000);
    this.beam.rotation.y = -Math.atan2(bz, bx);
    this.beamFan.scale.set(len, len, 1);
    this.beamMat.color.set(seen ? "#3FD07A" : "#8FB3C9");
    this.seenMark.visible = !!seen;
    if (seen) {
      this.seenMark.position.set(seen.x, 5, seen.z);
      this.seenMark.scale.setScalar(seen.r + 30);
    }
    const w = this.words;
    this.onStatus(seen ? `${this.turretAngle}° · ${w[`thing.${seen.name}`] ?? seen.name} · ${Math.round(mm / 10)} cm` : `${this.turretAngle}° · ${w.nothing ?? "nothing"}`, seen ? "ok" : "warn");
  }

  // ─── Dragging things ────────────────────────────────────────────────────────

  private floorAt(e: PointerEvent): THREE.Vector3 | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return this.ray.ray.intersectPlane(this.floorPlane, new THREE.Vector3());
  }

  private down(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    if (this.mode === "car") {
      const hit = this.ray.intersectObjects(this.boxes.map((b) => b.mesh))[0];
      const b = hit && this.boxes.find((b) => b.mesh === hit.object);
      if (!b) return;
      this.dragging = {
        set: (x, z) => {
          b.x = Math.max(-ROOM_W / 2 + BOX / 2, Math.min(ROOM_W / 2 - BOX / 2, x));
          b.z = Math.max(-ROOM_D / 2 + BOX / 2, Math.min(ROOM_D / 2 - BOX / 2, z));
          b.mesh.position.set(b.x, BOX / 2, b.z);
        },
      };
    } else if (this.mode === "radar") {
      const hit = this.ray.intersectObjects(this.things.map((t) => t.group), true)[0];
      if (!hit) return;
      const t = this.things.find((t) => { let o: THREE.Object3D | null = hit.object; while (o && o !== t.group) o = o.parent; return o === t.group; });
      if (!t) return;
      const p = this.floorAt(e);
      const dx = p ? t.x - p.x : 0, dz = p ? t.z - p.z : 0;
      this.dragging = { set: (x, z) => this.moveThing(t.name, x + dx, z + dz), thing: t };
    } else return;
    this.controls.enabled = false;
  }

  private move(e: PointerEvent) {
    if (!this.dragging) return;
    const p = this.floorAt(e);
    if (p) this.dragging.set(p.x, p.z);
  }

  private up() {
    this.dragging = null;
    this.controls.enabled = this.cam === "orbit";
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
      if (this.mode === "drone") this.droneStep(dt);
      else if (this.mode === "radar") this.radarStep(dt);
      this.cameraStep();
      this.renderer.render(this.scene, this.camera);
    };
    this.showGates();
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
