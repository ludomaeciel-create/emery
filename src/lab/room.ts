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
import { DynRes } from "./dynres";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { makeBattery, makeBlock, makeDriver, makeFc, makeF450, makeGear, makeRx, makeSonar, canvasTex, makeTurret, makeUno, std, type Motor, type Quadframe, type Servo } from "./parts";
import { QuadFlight, type Arm, type Out, type Sticks } from "./drone";
import { SEA_Y, SUN_DIR, WORLD_R, buildWorld, groundAt, type SurfaceKind, type World } from "./world";
import { groundTexture, makeBall, makeFence, makeFpvDrone, makeMiniDrone, makeSandbag, makeShed, makeStandee, makeToyCar, makeTree, type MiniDrone } from "./scenery";
import { environment, HOOP_R, HOOP_TUBE, HOOP_Y, lawn, makeBench, makeBuilding, makeCar, makeHoop, makeLamp, makePlant, makeRoundTree, makeRug, makeShelf, makeSky, makeSofa, makeTable, paving, parquet, type Hoop } from "./city";
import { Street } from "./street";

/** Phones and tablets: fewer pixels and smaller shadows, so the 3D stays smooth. */
const LIGHT = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/** Can this GPU reverse its depth buffer (EXT_clip_control)? */
function hasClipControl() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ok = !!gl?.getExtension("EXT_clip_control");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

// The car's living room: 5 × 4 m, walls cut away low so you can see in.
const ROOM_W = 5000, ROOM_D = 4000, WALL = 900;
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

export type RoomMode = "car" | "drone" | "radar" | "street";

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
/** A big sky dome for the drone world: a blue gradient, haze at the horizon and a sun with its glow (drawn behind everything). */
function bigSky(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: { sun: { value: SUN_DIR.clone() } },
    vertexShader: "varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vDir; uniform vec3 sun;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        vec3 zenith = vec3(0.16, 0.38, 0.72), horizon = vec3(0.66, 0.78, 0.90), below = vec3(0.45, 0.58, 0.70);
        vec3 c = mix(horizon, zenith, pow(max(h, 0.0), 0.55));
        if (h < 0.0) c = mix(horizon, below, clamp(-h * 5.0, 0.0, 1.0));
        float s = max(dot(d, normalize(sun)), 0.0);
        c += vec3(1.0, 0.86, 0.62) * (pow(s, 8.0) * 0.25 + pow(s, 64.0) * 0.5) + vec3(1.0, 0.97, 0.9) * smoothstep(0.9993, 0.9997, s);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), m);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  // Always round the camera that draws it — the main one, and the sea's mirror camera too.
  sky.onBeforeRender = (_r, _s, cam) => sky.matrixWorld.setPosition(cam.matrixWorld.elements[12], cam.matrixWorld.elements[13], cam.matrixWorld.elements[14]);
  return sky;
}

/** orbit: turn around it with the mouse · chase: behind it · fpv: from its own eyes · top: from above. */
/** far: chase from further back and higher · cine: a slow film camera turning round it (drone only). */
export type CamMode = "orbit" | "chase" | "fpv" | "top" | "far" | "cine";
export const CAMS: CamMode[] = ["orbit", "chase", "fpv", "top", "far", "cine"];
/** The cameras only the drone has. */
export const DRONE_CAMS: CamMode[] = ["far", "cine"];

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
  gate: Hoop;
  /** Middle, metres; the way through (n) and across (u). */
  x: number;
  z: number;
  nx: number;
  nz: number;
}

/** A simple solid in the drone field, metres: an upright cylinder or a box. */
type Solid = ({ kind: "cyl"; x: number; z: number; r: number; y0: number; y1: number } | { kind: "box"; x0: number; x1: number; z0: number; z1: number; y0?: number; y1: number }) & {
  /** Flat on top: the drone can land there (a roof, a car, a bench…). */
  what?: SurfaceKind | "bench";
};

export class TestRoom {
  readonly el: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private frames = 0;
  private dyn: DynRes | null = null;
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
  /** The street for the traffic lights. */
  readonly street = new Street();
  private sky!: THREE.Mesh;
  /** Furniture the car can't drive through (and its sensor sees): x0, x1, z0, z1. */
  private statics: [number, number, number, number][] = [];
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
  private bigSky!: THREE.Mesh;
  /** Dragging round the drone in the chase cameras: how far turned (radians), and when last dragged. */
  private look = { yaw: 0, pitch: 0, at: -99, dragging: false, x: 0, y: 0 };
  world: World | null = null;
  /** Fast mode: the drone leans further and the air holds it back less (F, or the button). */
  fast = false;
  /** What the drone stands on now ("roof", "car"…), or why it crashed. */
  private onWhat: string | null = null;
  private crashWhy: "water" | "far" | "hit" | null = null;
  /** The chase camera's distance (mouse wheel), 1 = normal. */
  private chaseZoom = 1;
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
    // A log depth buffer: the drone world reaches kilometres away and stays sharp up close.
    // On phones the log depth buffer is slow (every pixel writes its own depth, so the GPU
    // cannot skip hidden ones). A reversed depth buffer is as sharp far away and costs
    // nothing, where the phone's GPU has it; elsewhere the log one stays.
    const reversed = LIGHT && hasClipControl();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: !reversed, reverseDepthBuffer: reversed });
    if (LIGHT) this.dyn = new DynRes(this.renderer, { start: 1.25 });
    else this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = LIGHT ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    host.append(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(42, 1, 10, 30_000_000);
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
    // The wheel brings the chase cameras closer or further (orbit has its own zoom).
    el.addEventListener("wheel", (e) => {
      if (this.cam === "orbit" || this.cam === "fpv" || this.cam === "top") return;
      e.preventDefault();
      this.chaseZoom = Math.max(0.4, Math.min(4, this.chaseZoom * Math.exp(e.deltaY * 0.0012)));
    }, { passive: false });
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
    sun.shadow.mapSize.set(LIGHT ? 1024 : 2048, LIGHT ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -1500, right: 1500, top: 1100, bottom: -1100, near: 100, far: 9000 });
    s.add(sun, sun.target);
    s.environment = environment(this.renderer);
    s.environmentIntensity = 0.35;
    this.sky = makeSky();
    s.add(this.sky);
    // The drone world's sky: deep blue up high, hazy at the horizon, a glow round the sun.
    this.bigSky = bigSky();
    this.bigSky.visible = false;
    s.add(this.bigSky);
    this.street.group.visible = false;
    s.add(this.street.group);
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
    const add = (o: THREE.Object3D) => {
      s.add(o);
      this.indoor.push(o);
      return o;
    };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_W, ROOM_D), new THREE.MeshStandardMaterial({ map: parquet(ROOM_W / 1000, ROOM_D / 1000), roughness: 0.55 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    add(floor);
    // Low walls (the room is cut away so you can see in), with a skirting board.
    const wallMat = new THREE.MeshStandardMaterial({ color: "#E9E4DA", roughness: 0.9 }), skirt = new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.6 });
    for (const [w, d, x, z] of [[ROOM_W + 120, 60, 0, -ROOM_D / 2 - 30], [ROOM_W + 120, 60, 0, ROOM_D / 2 + 30], [60, ROOM_D, -ROOM_W / 2 - 30, 0], [60, ROOM_D, ROOM_W / 2 + 30, 0]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL, d), wallMat);
      m.position.set(x, WALL / 2, z);
      m.castShadow = m.receiveShadow = true;
      add(m);
      const k = new THREE.Mesh(new THREE.BoxGeometry(w + (d < 100 ? 0 : 20), 90, d + 20), skirt);
      k.position.set(x, 45, z);
      add(k);
    }
    add(makeRug(2600, 1800)).position.set(-600, 3, -600);
    // Furniture, and the boxes it puts in the car's way (x0, x1, z0, z1).
    const sofa = makeSofa(2200);
    sofa.position.set(-600, 0, -1550);
    add(sofa);
    this.statics.push([-1700, 500, -1975, -1125]);
    const chair = makeSofa(900, "#A0624A");
    chair.position.set(1600, 0, -1500);
    add(chair);
    this.statics.push([1150, 2050, -1925, -1075]);
    const table = makeTable(1100, 600);
    table.position.set(-600, 0, -450);
    add(table);
    for (const x of [-1125, -125]) for (const z of [-725, -225]) this.statics.push([x, x + 50, z, z + 50]);
    const shelf = makeShelf(1200, 1800, 350);
    shelf.rotation.y = -Math.PI / 2;
    shelf.position.set(2325, 0, 900);
    add(shelf);
    this.statics.push([2150, 2500, 300, 1500]);
    const tv = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: "#3B2E25", roughness: 0.6 });
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1600, 450, 450), wood);
    stand.position.y = 225;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1300, 750, 40), new THREE.MeshPhysicalMaterial({ color: "#0B0D10", roughness: 0.1, metalness: 0.4 }));
    screen.position.set(0, 450 + 420, 0);
    tv.add(stand, screen);
    tv.position.set(-300, 0, 1775);
    tv.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    add(tv);
    this.statics.push([-1100, 500, 1550, 2000]);
    const plant = makePlant();
    plant.position.set(-2200, 0, 1700);
    add(plant);
    this.statics.push([-2400, -2000, 1500, 1900]);
    // Toy boxes you can drag around.
    const colors = ["#C49A6C", "#D9A441", "#5E8BC9", "#C8574A", "#6BA35A"];
    for (const [i, [x, z]] of [[300, 400], [1200, 300], [-1600, -400], [800, -500], [1500, 1200]].entries()) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(BOX, BOX, BOX), new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.8 }));
      m.position.set(x, BOX / 2, z);
      m.castShadow = m.receiveShadow = true;
      add(m);
      this.boxes.push({ mesh: m, x, z });
    }
  }

  // ─── The drone field: a city park ───────────────────────────────────────────

  private buildField() {
    const f = this.field;
    // Asphalt everywhere, a park in the middle, pavements round it, buildings beyond.
    // The city, the hills, the mountains and the sea all around the park (world.ts).
    this.world = buildWorld(LIGHT);
    f.add(this.world.group);
    for (const w of this.world.surfaces) {
      if (w.kind === "box") this.solids.push({ kind: "box", x0: w.x0, x1: w.x1, z0: w.z0, z1: w.z1, y0: w.y0, y1: w.y1, what: w.what });
      else this.solids.push({ kind: "cyl", x: w.x, z: w.z, r: w.r, y0: w.y0, y1: w.y1, what: w.what });
    }
    const pave = new THREE.Mesh(new THREE.BoxGeometry(32000, 120, 32000), new THREE.MeshStandardMaterial({ map: paving(32, 32), roughness: 0.9 }));
    pave.position.y = 60;
    pave.receiveShadow = true;
    f.add(pave);
    const grass = new THREE.Mesh(new THREE.BoxGeometry(26000, 140, 26000), new THREE.MeshStandardMaterial({ map: lawn(20, 20), roughness: 1 }));
    grass.position.y = 70;
    grass.receiveShadow = true;
    f.add(grass);
    // Paths across the park and a round plaza with the landing pad.
    const pathMat = new THREE.MeshStandardMaterial({ map: paving(13, 1.5), roughness: 0.9 });
    for (const rot of [0, Math.PI / 2]) {
      const pth = new THREE.Mesh(new THREE.BoxGeometry(26000, 150, 2600), pathMat);
      pth.position.y = 76;
      pth.rotation.y = rot;
      pth.receiveShadow = true;
      f.add(pth);
    }
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(4200, 4200, 160, 64), new THREE.MeshStandardMaterial({ map: paving(4, 4), roughness: 0.9 }));
    plaza.position.y = 80;
    plaza.receiveShadow = true;
    f.add(plaza);
    const pad = new THREE.Mesh(new THREE.CircleGeometry(700, 48), new THREE.MeshStandardMaterial({ color: "#2F3338", roughness: 0.8 }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 162;
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.RingGeometry(520, 580, 48), new THREE.MeshBasicMaterial({ color: "#F2C230" }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 164;
    const hBar = new THREE.Mesh(new THREE.PlaneGeometry(60, 420), new THREE.MeshBasicMaterial({ color: "#F2C230" }));
    hBar.rotation.x = -Math.PI / 2;
    for (const z of [-130, 130]) {
      const b = hBar.clone();
      b.position.set(0, 164, z);
      b.rotation.z = Math.PI / 2;
      f.add(b);
    }
    const mid = new THREE.Mesh(new THREE.PlaneGeometry(260, 60), new THREE.MeshBasicMaterial({ color: "#F2C230" }));
    mid.rotation.x = -Math.PI / 2;
    mid.rotation.z = Math.PI / 2;
    mid.position.y = 164;
    f.add(pad, ring, mid);
    // Five racing hoops on a loop round the plaza.
    const a = 8.5, b = 7;
    for (let k = 0; k < 5; k++) {
      const t = Math.PI + 0.9 + (k * 2 * Math.PI) / 5;
      const x = a * Math.cos(t), z = b * Math.sin(t);
      const tx = -a * Math.sin(t), tz = b * Math.cos(t), tl = Math.hypot(tx, tz);
      const gate = makeHoop(k + 1);
      gate.group.position.set(x * 1000, 140, z * 1000);
      gate.group.rotation.y = -Math.atan2(tz, tx);
      f.add(gate.group);
      this.gates.push({ gate, x, z, nx: tx / tl, nz: tz / tl });
    }
    // Trees round the edge of the lawn, lamps and benches by the paths.
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.2;
      if (Math.abs(Math.sin(ang * 2)) < 0.18) continue; // leave the paths free
      const r = 11.3 + (i % 3) * 0.3, x = Math.cos(ang) * r, z = Math.sin(ang) * r, sc = 0.85 + (i % 4) * 0.08;
      const tree = makeRoundTree(sc, i);
      tree.position.set(x * 1000, 140, z * 1000);
      f.add(tree);
      this.solids.push({ kind: "cyl", x, z, r: 0.3 * sc, y0: 0, y1: 2.8 * sc });
      this.solids.push({ kind: "cyl", x, z, r: 1.6 * sc, y0: 2.2 * sc, y1: 5.9 * sc });
    }
    for (const [x, z, rot] of [[5.2, 1.9, 0], [-5.2, -1.9, Math.PI], [1.9, -5.2, -Math.PI / 2], [-1.9, 5.2, Math.PI / 2]]) {
      const lamp = makeLamp();
      lamp.position.set(x * 1000, 150, z * 1000);
      lamp.rotation.y = rot + Math.PI;
      f.add(lamp);
      this.solids.push({ kind: "cyl", x, z, r: 0.15, y0: 0, y1: 5.1 });
      // The lamp's arm reaches 1.2 m over the path.
      const ax = x - Math.cos(rot) * 0.95, az = z + Math.sin(rot) * 0.95;
      this.solids.push({ kind: "cyl", x: ax, z: az, r: 0.5, y0: 4.6, y1: 5.1 });
    }
    for (const [x, z, rot] of [[3.2, 2.6, Math.PI], [-3.2, -2.6, 0], [2.6, -3.2, Math.PI / 2], [-2.6, 3.2, -Math.PI / 2]]) {
      const bench = makeBench();
      bench.position.set(x * 1000, 160, z * 1000);
      bench.rotation.y = rot;
      f.add(bench);
      this.solids.push({ kind: "cyl", x, z, r: 1, y0: 0, y1: 1, what: "bench" });
    }
    // Parked cars on the roads round the park, and the buildings.
    for (let i = 0; i < 10; i++) {
      const side = i % 4, along = -12 + ((i * 5) % 24);
      const car = makeCar(i + 2);
      const x = side === 0 ? along : side === 1 ? 17.6 : side === 2 ? -along : -17.6;
      const z = side === 0 ? 17.6 : side === 1 ? along : side === 2 ? -17.6 : -along;
      car.position.set(x * 1000, 0, z * 1000);
      car.rotation.y = side % 2 ? Math.PI / 2 : 0;
      f.add(car);
      this.solids.push({ kind: "box", x0: x - (side % 2 ? 1 : 2.2), x1: x + (side % 2 ? 1 : 2.2), z0: z - (side % 2 ? 2.2 : 1), z1: z + (side % 2 ? 2.2 : 1), y1: 1.45, what: "car" });
    }
    for (let i = 0; i < 20; i++) {
      const side = i % 4, along = -30 + Math.floor(i / 4) * 14;
      const w = 10 + ((i * 7) % 6), h = 14 + ((i * 13) % 34);
      const bld = makeBuilding(w * 1000, 11000, h * 1000, i);
      const off = 21 + 5.5;
      const x = side === 0 ? along : side === 1 ? off : side === 2 ? -along : -off;
      const z = side === 0 ? off : side === 1 ? along : side === 2 ? -off : -along;
      bld.position.set(x * 1000, 0, z * 1000);
      bld.rotation.y = side % 2 ? Math.PI / 2 : 0;
      f.add(bld);
      // Its walls stop the drone; its roof is a place to land.
      const hx = side % 2 ? 5.6 : w / 2 + 0.1, hz = side % 2 ? w / 2 + 0.1 : 5.6;
      this.solids.push({ kind: "box", x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, y1: h + 0.4, what: "roof" });
    }
    f.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m !== pave && m !== grass && !this.world?.group.getObjectById(m.id)) m.castShadow = true;
    });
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
    this.blob.position.y = 170;
    f.add(this.blob);
    f.visible = false;
    this.scene.add(f);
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
    this.street.group.visible = mode === "street";
    const outside = mode !== "car";
    this.sky.visible = outside;
    this.scene.background = new THREE.Color(!outside ? "#1A222E" : mode === "drone" ? "#A8C7E5" : "#D6E4EE");
    // The drone world is 2 km wide: the haze starts far away, and the sky is pushed out to the horizon.
    this.scene.fog = !outside ? null : mode === "drone" ? new THREE.Fog("#A8C7E5", 600_000, LIGHT ? 6_000_000 : 11_000_000) : new THREE.Fog("#D6E4EE", mode === "street" ? 40000 : 30000, 85000);
    this.sky.visible = outside && mode !== "drone";
    this.bigSky.visible = mode === "drone";
    const sc = this.sun.shadow.camera;
    if (mode === "drone") Object.assign(sc, { left: -40000, right: 40000, top: 40000, bottom: -40000 });
    else if (mode === "radar") Object.assign(sc, { left: -6000, right: 6000, top: 6000, bottom: -6000 });
    else if (mode === "street") Object.assign(sc, { left: -16000, right: 16000, top: 16000, bottom: -16000, far: 60000 });
    else Object.assign(sc, { left: -3000, right: 3000, top: 2600, bottom: -2600 });
    sc.updateProjectionMatrix();
    if (mode === "radar") {
      this.sun.position.set(-2000, 7000, 3000);
      this.sun.target.position.set(2000, 0, 0);
    } else if (mode === "street") {
      this.sun.position.set(-8000, 22000, 9000);
      this.sun.target.position.set(0, 0, 0);
    } else {
      this.sun.position.set(-1500, 4500, 2200);
      this.sun.target.position.set(0, 0, 0);
    }
    this.sun.shadow.camera.far = mode === "street" ? 60000 : mode === "drone" ? 400000 : 12000;
    sc.updateProjectionMatrix();
    if (changed || !this.last) this.setCam(mode === "drone" ? "chase" : "orbit", true);
    else if (mode !== "drone" && DRONE_CAMS.includes(this.cam)) this.setCam("chase");
  }

  // ─── The street ─────────────────────────────────────────────────────────────

  /** The traffic light on the bench (red, yellow, green LEDs lit). */
  setStreetLights(red: boolean, yellow: boolean, green: boolean) {
    this.street.setLights(red, yellow, green);
  }

  private streetStep(dt: number) {
    this.street.step(dt);
    const st = this.street.state(), w = this.words;
    const parts = [`${w.cars ?? "Cars"}: ${st.waiting} ${w.waiting ?? "waiting"} · ${st.passed} ${w.through ?? "through"}`];
    if (st.crossing) parts.push(`${st.crossing} ${w.crossingNow ?? "crossing"}`);
    this.onStatus(parts.join(" · "), st.crossing ? "warn" : "ok");
  }

  // ─── Cameras ────────────────────────────────────────────────────────────────

  /** Where the camera looks: the car, the drone, or the middle of the radar room. */
  private focus(): THREE.Vector3 {
    if (this.mode === "drone") return this.drone.position.clone().add(new THREE.Vector3(0, 80, 0));
    if (this.mode === "radar") return new THREE.Vector3(1600, 100, 0);
    if (this.mode === "street") return new THREE.Vector3(-3500, 2200, 900);
    return new THREE.Vector3(this.x, 60, this.z);
  }

  /** orbit · chase · fpv · top. `home` puts the orbit camera back to a good first view. */
  setCam(cam: CamMode, home = false) {
    this.cam = cam;
    this.controls.enabled = cam === "orbit";
    const f = this.focus();
    if (cam === "orbit") {
      const off = this.mode === "street" ? new THREE.Vector3(-19000, 3700, -3800) : this.mode === "drone" ? new THREE.Vector3(-2600, 1500, 2600) : this.mode === "radar" ? new THREE.Vector3(-1500, 1500, 1500) : new THREE.Vector3(-1000, 1050, 1250);
      if (home || this.camera.position.distanceTo(f) > 8000 || this.camera.position.distanceTo(f) < 200) {
        this.camera.position.copy(f).add(off);
        if (this.mode === "car") this.camera.position.set(-3600, 3300, 4300);
        if (this.mode === "radar") this.camera.position.set(-2300, 2600, 2600);
        if (this.mode === "street") this.camera.position.set(-24000, 5200, -3200);
      }
      this.controls.target.copy(this.mode === "car" && home ? new THREE.Vector3(0, 0, 0) : f);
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
    const jump = this.snap; // after a reset or a "Go to": straight there, no glide
    this.snap = false;
    if (this.cam === "orbit") {
      // Turn around it with the mouse; the camera comes along when it moves.
      const d = f.clone().sub(this.lastFocus);
      cam.position.add(d);
      this.controls.target.add(d);
      this.controls.update();
    } else if (this.cam === "chase") {
      if (this.mode === "drone") {
        const { yaw, pitch } = this.lookNow();
        const h = this.flight.attitude().heading + yaw, p = this.drone.position, z = this.chaseZoom;
        const el = Math.max(-0.15, Math.min(1.35, 0.49 + pitch)), d = 1700 * z;
        cam.position.lerp(new THREE.Vector3(p.x - Math.cos(h) * Math.cos(el) * d, p.y + Math.sin(el) * d, p.z - Math.sin(h) * Math.cos(el) * d), jump ? 1 : yaw || pitch ? Math.min(1, k * 2) : k * 0.8);
        cam.lookAt(p.x + Math.cos(h) * 600 * (1 - Math.abs(yaw) / Math.PI), p.y + 100, p.z + Math.sin(h) * 600 * (1 - Math.abs(yaw) / Math.PI));
      } else if (this.mode === "street") {
        // Behind the first car of the queue (or the waiting line), at a driver's height.
        const c = this.street.leadCar() ?? { x: -9000, z: 1600 };
        cam.position.lerp(new THREE.Vector3(c.x - 9000, 3200, c.z + 1200), k);
        cam.lookAt(c.x + 6000, 600, c.z - 600);
      } else if (this.mode === "radar") {
        // Behind the turret, looking where it looks.
        cam.position.lerp(new THREE.Vector3(TUR_X - 900, 650, TUR_Z), k);
        cam.lookAt(TUR_X + 2000, 60, TUR_Z);
      } else {
        const back = new THREE.Vector3(this.x - Math.cos(this.heading) * 650, 420, this.z - Math.sin(this.heading) * 650);
        cam.position.lerp(back, k);
        cam.lookAt(this.x + Math.cos(this.heading) * 300, 40, this.z + Math.sin(this.heading) * 300);
      }
    } else if (this.cam === "far" && this.mode === "drone") {
      // Far behind and high up: to see where you are going in the big world.
      const { yaw, pitch } = this.lookNow();
      const h = this.flight.attitude().heading + yaw, p = this.drone.position, z = this.chaseZoom;
      const el = Math.max(0, Math.min(1.4, 0.46 + pitch)), d = 10000 * z;
      cam.position.lerp(new THREE.Vector3(p.x - Math.cos(h) * Math.cos(el) * d, p.y + Math.sin(el) * d, p.z - Math.sin(h) * Math.cos(el) * d), jump ? 1 : yaw || pitch ? Math.min(1, k * 2) : k * 0.5);
      cam.lookAt(p.x + Math.cos(h) * 4000, p.y, p.z + Math.sin(h) * 4000);
    } else if (this.cam === "cine" && this.mode === "drone") {
      // A film camera turning slowly round the drone, a little below it, looking up.
      const p = this.drone.position, a = this.clock * 0.18, r = 4200 * this.chaseZoom;
      cam.position.lerp(new THREE.Vector3(p.x + Math.cos(a) * r, p.y + 600 + Math.sin(this.clock * 0.3) * 500, p.z + Math.sin(a) * r), jump ? 1 : k * 0.6);
      cam.lookAt(p.x, p.y + 100, p.z);
    } else if (this.cam === "fpv") {
      if (this.mode === "drone") {
        // A racing drone's camera: on the nose, tilted up 20°.
        const q = this.flight.q;
        cam.position.copy(this.drone.position).add(new THREE.Vector3(210, 120, 0).applyQuaternion(q));
        cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0))).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, 0)));
      } else if (this.mode === "street") {
        // The driver's seat of the first car, or a pedestrian at the kerb.
        const c = this.street.leadCar();
        if (c) {
          cam.position.set(c.x + 200, 1250, c.z - 350);
          cam.lookAt(c.x + 12000, 1500, c.z - 600);
        } else {
          cam.position.set(-2000, 1650, -4400);
          cam.lookAt(1500, 1300, 4000);
        }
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
      const hgt = this.mode === "drone" ? this.drone.position.y + 9000 : this.mode === "radar" ? 7500 : this.mode === "street" ? 34000 : 5600;
      const c = this.mode === "street" ? new THREE.Vector3(-4000, 0, 0) : this.mode === "radar" ? new THREE.Vector3(2200, 0, 0) : this.mode === "car" ? new THREE.Vector3(0, 0, 0) : f;
      cam.position.lerp(new THREE.Vector3(c.x, hgt, c.z + 1), Math.min(1, k * 1.5));
      cam.up.set(0, 0, -1);
      cam.lookAt(c.x, 0, c.z);
      cam.up.set(0, 1, 0);
    }
    // In the big world the following cameras stay above the hills (not inside a mountain behind the drone).
    if (this.mode === "drone" && (this.cam === "chase" || this.cam === "far" || this.cam === "cine")) {
      const c = cam.position, gh = this.world ? this.world.height(c.x / 1000, c.z / 1000) : groundAt(c.x / 1000, c.z / 1000), low = (Math.max(gh, SEA_Y) + 1.5) * 1000 + 160;
      if (c.y < low) {
        c.y = low;
        cam.lookAt(this.drone.position.x, this.drone.position.y + 100, this.drone.position.z);
      }
    }
    this.lastFocus.copy(f);
  }

  // ─── Keys ───────────────────────────────────────────────────────────────────

  private key(e: KeyboardEvent, down: boolean) {
    if (!this.isOpen) return;
    if ((e.target as HTMLElement)?.closest?.("input, textarea, select")) return;
    // 1–4: the cameras, in every room.
    const n = Number(e.key);
    if (n >= 1 && n <= CAMS.length && !e.ctrlKey && !e.metaKey && !e.altKey && (this.mode === "drone" || !DRONE_CAMS.includes(CAMS[n - 1]))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (down) this.setCam(CAMS[n - 1]);
      return;
    }
    if (this.mode !== "drone") return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!["w", "a", "s", "d", "q", "e", " ", "ArrowUp", "ArrowDown", "r", "b"].includes(k)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (k === "b") {
      if (down && !e.repeat) this.toggleFast();
      return;
    }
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

  /** Fast mode on or off (the onFast callback updates the button). */
  toggleFast() {
    this.fast = !this.fast;
    this.onFast(this.fast);
  }
  onFast: (on: boolean) => void = () => undefined;

  toggleArm() {
    if (this.flight.armed) return void this.flight.arm(false);
    if (!this.canArm || !this.hasRc) return;
    this.flight.arm(true);
  }

  /** On-screen sticks (phones): hold a key down from a touch button. */
  press(key: "w" | "a" | "s" | "d" | "q" | "e" | "ArrowUp" | "ArrowDown", down: boolean) {
    if (down) this.keys.add(key);
    else this.keys.delete(key);
  }

  private sticks(): Sticks {
    const k = this.keys, axis = (a: string, b: string) => (k.has(a) ? 1 : 0) - (k.has(b) ? 1 : 0);
    // No receiver signal: a real controller "fails safe" and comes down slowly.
    if (!this.hasRc) return { climb: -0.4, forward: 0, right: 0, turn: 0 };
    return { climb: axis("ArrowUp", "ArrowDown"), forward: axis("w", "s"), right: axis("d", "a"), turn: axis("e", "q"), sport: this.fast };
  }

  /**
   * Is this point (metres) inside a tree, a lamp, a wall or a hoop? Flat tops
   * (roofs, cars, benches, boats, the pier) stop the drone only from the side:
   * from above it lands on them (see droneFloor).
   */
  private droneBlocked = (x: number, y: number, z: number) => {
    if (Math.hypot(x, z) > WORLD_R || y > 2600) {
      this.crashWhy = "far";
      return true;
    }
    const m = 0.2; // the props stick out about this far
    for (const s of this.solids) {
      if (s.kind === "cyl") {
        const top = s.what ? s.y1 - 0.03 : s.y1 + m;
        if (y > s.y0 - m && y < top && Math.hypot(x - s.x, z - s.z) < s.r + m) return true;
      } else if (x > s.x0 - m && x < s.x1 + m && z > s.z0 - m && z < s.z1 + m && y < (s.what ? s.y1 - 0.03 : s.y1 + m) && y > (s.y0 ?? -1e9)) return true;
    }
    // A hoop: its ring and its pole. Through the middle is free.
    const R = HOOP_R / 1000, T = HOOP_TUBE / 1000, cy = HOOP_Y / 1000 + 0.14;
    for (const g of this.gates) {
      const along = (x - g.x) * g.nx + (z - g.z) * g.nz;
      if (Math.abs(along) > T + m) continue;
      const side = (x - g.x) * -g.nz + (z - g.z) * g.nx, up = y - cy;
      if (Math.abs(Math.hypot(side, up) - R) < T + m) return true;
      if (Math.abs(side) < 0.04 + m && y < cy - R) return true;
    }
    return false;
  };

  /**
   * The surface under the drone (metres): the highest flat top below `y` —
   * a roof, a car, a boat… — or the ground (the park, the streets, the hills),
   * or the sea. Remembers what it is, for the status line.
   */
  private droneFloor = (x: number, y: number, z: number) => {
    // The ground: the park and pavements are 16 cm up, the streets at 0, then hills or water.
    const ax = Math.abs(x), az = Math.abs(z);
    let floor: number, what = "ground";
    if (ax < 16 && az < 16) floor = 0;
    else {
      const gy = this.world ? this.world.height(x, z) : groundAt(x, z);
      if (gy < SEA_Y) {
        floor = SEA_Y - 0.16;
        what = "water";
      } else {
        // On a city block's pavement (blocks are 56 m, every 70 m), or in the street.
        const bx = ((x % 70) + 70) % 70, bz = ((z % 70) + 70) % 70;
        const onBlock = (bx < 28 || bx > 42) && (bz < 28 || bz > 42) && gy === 0 && ax > 42;
        floor = gy - 0.16 + (onBlock ? 0.15 : 0);
      }
    }
    for (const s of this.solids) {
      if (!s.what || s.y1 > y + 0.05 || s.y1 <= floor) continue;
      const inside = s.kind === "cyl" ? Math.hypot(x - s.x, z - s.z) < s.r : x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
      if (inside) {
        floor = s.y1;
        what = s.what;
      }
    }
    this.onWhat = what;
    return floor;
  };

  /** Did the drone go through a hoop between `a` and `b` (metres)? */
  private gateCrossed(a: THREE.Vector3, b: THREE.Vector3): number {
    const R = HOOP_R / 1000, cy = HOOP_Y / 1000 + 0.14;
    for (const [i, g] of this.gates.entries()) {
      const s0 = (a.x - g.x) * g.nx + (a.z - g.z) * g.nz, s1 = (b.x - g.x) * g.nx + (b.z - g.z) * g.nz;
      if (s0 === s1 || Math.sign(s0) === Math.sign(s1)) continue;
      const t = s0 / (s0 - s1), p = a.clone().lerp(b, t);
      const side = (p.x - g.x) * -g.nz + (p.z - g.z) * g.nx;
      if (Math.hypot(side, p.y - cy) < R - 0.05) return i;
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
      const was = f.state;
      f.step(Math.min(0.005, dt - t), this.sticks(), this.droneBlocked, this.droneFloor);
      // Down on the sea: drones don't swim.
      if (f.state === "landed" && this.onWhat === "water") {
        f.state = "crashed";
        f.armed = false;
        this.crashWhy = "water";
      }
      if (f.state === "crashed" && was !== "crashed" && !this.crashWhy) this.crashWhy = "hit";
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
    const p = this.drone.position.set(f.pos.x * 1000, f.pos.y * 1000 + 160, f.pos.z * 1000); // the plaza is 16 cm up
    this.drone.quaternion.copy(f.q);
    this.world?.step(this.clock);
    // The soft shadow spot sits on whatever is under the drone.
    const under = this.droneFloor(f.pos.x, f.pos.y + 0.01, f.pos.z) * 1000 + 160;
    this.blob.position.set(p.x, under + 10, p.z);
    const k = Math.min(1, (p.y - under) / 8000);
    this.blob.scale.setScalar(1 + k * 1.5);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = 1 - k * 0.85;
    // The sun's shadows follow the drone around the field.
    this.sun.target.position.set(p.x, p.y - 2000, p.z);
    this.sun.position.set(p.x + SUN_DIR.x * 190000, p.y + SUN_DIR.y * 190000, p.z + SUN_DIR.z * 190000);
    const rps = (a: Arm) => Math.sqrt(Math.max(0, f.thrust[a]) / 8.5) * 130 * (a === "FL" || a === "RR" ? -1 : 1);
    this.droneFrame?.setSpins([rps("FR"), rps("FL"), rps("RL"), rps("RR")]);
    const w = this.words;
    const race = this.lapStart !== null
      ? ` · ${w.gate ?? "Gate"} ${this.nextGate + 1}/${this.gates.length} · ${(this.clock - this.lapStart).toFixed(1)} s`
      : this.lastLap !== null
        ? ` · ${w.lap ?? "Lap"} ${this.lastLap.toFixed(1)} s (${w.best ?? "best"} ${this.bestLap!.toFixed(1)} s)`
        : "";
    const far = Math.hypot(f.pos.x, f.pos.z);
    const where = `${far > 30 ? ` · ${Math.round(far)} m ${w.fromHome ?? "from home"}` : ""}${this.fast ? ` · ${w.fastOn ?? "Fast"}` : ""}`;
    const on = f.state === "landed" && this.onWhat && this.onWhat !== "ground" ? ` · ${w[`on.${this.onWhat}`] ?? this.onWhat}` : "";
    if (f.state === "crashed") this.onStatus(this.crashWhy === "water" ? w.splash ?? "Splash!" : this.crashWhy === "far" ? w.tooFar ?? "Too far" : w.crashed ?? "Crashed", "bad");
    else if (!this.canArm) this.onStatus(w.noPower ?? "No power", "warn");
    else if (!this.hasRc) this.onStatus(w.noRc ?? "No radio", "warn");
    else if (!f.armed) this.onStatus((w.disarmed ?? "Disarmed") + on + where + race, "warn");
    else this.onStatus(`${f.state === "flying" ? w.flying ?? "Flying" : w.armed ?? "Armed"} · ${f.pos.y.toFixed(1)} m${on}${where}${race}`, "ok");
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

  /** The drone, straight to a place of the world (on top of what is there), ready to take off. */
  goTo(id: string) {
    const pl = this.world?.places.find((p) => p.id === id);
    if (!pl || this.mode !== "drone") return;
    const y = this.droneFloor(pl.x, 5000, pl.z);
    this.flight.reset(pl.x, pl.z, y);
    this.crashWhy = null;
    this.lapStart = null;
    this.setCam(this.cam === "orbit" || this.cam === "top" ? "chase" : this.cam, true);
  }

  /** Put things back where they started: the car, the drone (and the race), the radar room's things. */
  reset() {
    this.flight.reset(0, 0);
    this.crashWhy = null;
    this.nextGate = 0;
    this.lapStart = null;
    this.showGates();
    this.x = -700;
    this.z = 300;
    this.heading = -0.35;
    this.vl = this.vr = 0;
    this.place();
    if (this.mode === "street") this.street.reset();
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
    for (const [x0, x1, z0, z1] of this.statics) {
      const dx = Math.max(x0 - cx, cx - x1, 0), dz = Math.max(z0 - cz, cz - z1, 0);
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
      const slabs: [number, number, number, number][] = [...this.boxes.map((b) => [b.x - BOX / 2, b.x + BOX / 2, b.z - BOX / 2, b.z + BOX / 2] as [number, number, number, number]), ...this.statics];
      for (const [x0, x1, z0, z1] of slabs) {
        let t0 = 0, t1 = Infinity;
        for (const [o, d, lo, hi] of [[ox, dx, x0, x1], [oz, dz, z0, z1]] as const) {
          if (Math.abs(d) < 1e-9) {
            if (o < lo || o > hi) t0 = Infinity;
            continue;
          }
          const p = (lo - o) / d, q = (hi - o) / d;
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
    // Something seen but past what the sensor can measure is "nothing" too, never "Infinity cm".
    if (seen && !Number.isFinite(mm)) return void this.onStatus(`${this.turretAngle}° · ${w.nothing ?? "nothing"}`, "warn");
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
    } else if (this.mode === "drone" && (this.cam === "chase" || this.cam === "far" || this.cam === "cine")) {
      // Drag to look round the drone; let go and the camera comes back behind it.
      Object.assign(this.look, { dragging: true, x: e.clientX, y: e.clientY, at: this.clock });
      return;
    } else return;
    this.controls.enabled = false;
  }

  /** How far the camera is turned round the drone now: held while dragging, easing back 2 s after. */
  private lookNow() {
    const L = this.look;
    if (!L.dragging && this.clock - L.at > 2) {
      L.yaw *= 0.95;
      L.pitch *= 0.95;
      if (Math.abs(L.yaw) < 0.002) L.yaw = 0;
      if (Math.abs(L.pitch) < 0.002) L.pitch = 0;
    }
    return L;
  }

  private move(e: PointerEvent) {
    if (this.look.dragging) {
      const L = this.look;
      L.yaw += (e.clientX - L.x) * 0.008;
      L.pitch = Math.max(-0.6, Math.min(0.9, L.pitch + (e.clientY - L.y) * 0.006));
      L.yaw = Math.atan2(Math.sin(L.yaw), Math.cos(L.yaw));
      L.x = e.clientX;
      L.y = e.clientY;
      L.at = this.clock;
      return;
    }
    if (!this.dragging) return;
    const p = this.floorAt(e);
    if (p) this.dragging.set(p.x, p.z);
  }

  private up() {
    this.look.dragging = false;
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
      else if (this.mode === "street") this.streetStep(dt);
      this.cameraStep();
      // Phones: the shadows are redrawn every third frame, not every frame (the scene is
      // drawn twice when they are); a shadow two frames late is invisible, the speed is not.
      if (LIGHT) {
        this.renderer.shadowMap.autoUpdate = false;
        if (++this.frames % 3 === 0) this.renderer.shadowMap.needsUpdate = true;
      }
      this.dyn?.moving(now);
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

  /** What one frame of the room draws (for the speed checks). */
  drawInfo() {
    let lights = 0, shadowLights = 0, meshes = 0;
    this.scene.traverse((o) => {
      if ((o as THREE.Light).isLight) { lights++; if (o.castShadow) shadowLights++; }
      if ((o as THREE.Mesh).isMesh && o.visible) meshes++;
    });
    const r = this.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles, lights, shadowLights, meshes, ratio: this.renderer.getPixelRatio(), size: [this.renderer.domElement.width, this.renderer.domElement.height] };
  }

  get isOpen() {
    return this.raf !== 0;
  }
}
