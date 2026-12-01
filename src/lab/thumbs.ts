// Part pictures for the shelf, rendered from the very same 3D models the bench
// uses, so the card looks exactly like the part you get. One small renderer,
// drawn once per part and kept as a PNG.

import { batteryDef, buttonCap, ledScale, soundDef } from "./everyday";
import { makePowerSource, makeSounder, paintCap, resizeLed } from "./everydaymodels";
import { dcDef, servoDef } from "./motors";
import { makeDcMotor, servoLook } from "./motormodels";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { CatalogItem } from "./catalog";
import { makeBattery, makeBreadboard, makeButton, makeBuzzer, makeLed, makeMotor, makeNpn, makePot, makeResistor, makeRgb, makeScreen, makeSensor, makeServo, makeSonar, makeTurret, makeBlock, makeDht, makeBmp, makeGear, makeDriver, makeEsc, makeStand, makeF450, makeFc, makeRx, makeTmp, makeUno, makeWire, makeModule } from "./parts";
import { makeKitPart } from "./kitmodels";
import { kitPart } from "./kits";
import { makeSemi } from "./semimodels";
import { semiDef } from "./semis";
import { moduleDef } from "./modules";

const W = 240, H = 168;
const cache = new Map<string, string>();
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;

function setup() {
  if (renderer) return;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  // A soft studio: key light from the front left, a cool rim from behind.
  const key = new THREE.DirectionalLight("#fff6ea", 1.5);
  key.position.set(-60, 120, 90);
  const rim = new THREE.DirectionalLight("#cfe0ff", 0.7);
  rim.position.set(80, 60, -100);
  scene.add(key, rim);
}

function model(it: CatalogItem): THREE.Object3D {
  switch (it.type) {
    case "uno": return makeUno(0, 0, it.kind).group;
    case "breadboard": return makeBreadboard().group;
    case "led": {
      const l = makeLed(it.color ?? "#FF3B4E");
      resizeLed(l.group, ledScale(it.kind));
      return l.group;
    }
    case "button": { const b = makeButton().group; if (buttonCap(it.kind)) paintCap(b, buttonCap(it.kind)!); return b; }
    case "pot": {
      const p = makePot();
      p.setValue(0.3);
      return p.group;
    }
    case "buzzer": { const sd = soundDef(it.kind); return (sd && sd.look !== "buzzer" ? makeSounder(sd.look, sd.dia) : makeBuzzer(it.kind === "piezo" || !!sd?.passive)).group; }
    case "rgb": return makeRgb().group;
    case "tmp": return makeTmp();
    case "servo": { const sd = servoDef(it.kind); return makeServo(undefined, sd ? servoLook(sd) : undefined).group; }
    case "npn": return makeNpn();
    case "sonar": return makeSonar();
    case "turret": {
      const t = makeTurret().group;
      t.rotation.y = Math.PI; // show the sensor's eyes
      const g = new THREE.Group();
      g.add(t);
      return g;
    }
    case "block": return makeBlock();
    case "kit": return makeKitPart(kitPart(it.kind));
    case "semi": return makeSemi(semiDef(it.kind));
    case "dht": return makeDht(it.kind === "dht11");
    case "driver": return makeDriver();
    case "esc": return makeEsc();
    case "f450": return makeF450().group;
    case "fc": return makeFc();
    case "rx": return makeRx();
    case "bldc": return makeStand().group;
    case "gear": return makeGear().group;
    case "bmp": return makeBmp();
    case "mod": {
      const def = moduleDef(it.kind);
      if (!def) return makeBlock();
      const m = makeModule(def);
      // Show outputs lit, so the shelf picture says what they do.
      m.set(true, def.look === "laser" ? [0] : def.look === "seg7" ? [1, 1, 1, 1, 1, 1, 1, 0] : def.look === "tm1637" ? [1, 0x06, 0x5b | 0x80, 0x4f, 0x66] : def.look === "matrix" ? matrixPicture(def.chips ?? 1) : def.look === "keypad" ? [] : def.look === "stepper" || def.look === "nema" ? [1, 1, 0, 0, 30, 0] : [1, 1, 1]);
      m.tick?.(1200);
      // An OLED shows a little text on the shelf.
      m.group.traverse((o) => {
        const sc = o.userData.screen as { ctx: CanvasRenderingContext2D; tex: { needsUpdate: boolean } } | undefined;
        if (!sc) return;
        sc.ctx.fillStyle = "#DDEFFF";
        sc.ctx.font = "bold 22px monospace";
        sc.ctx.fillText("Hello!", 22, 30);
        sc.ctx.strokeStyle = "#DDEFFF";
        sc.ctx.lineWidth = 2;
        sc.ctx.strokeRect(10, 40, 108, 16);
        sc.ctx.fillRect(12, 42, 60, 12);
        sc.tex.needsUpdate = true;
      });
      return m.group;
    }
    case "lcd": {
      const sc = makeScreen();
      sc.show(["Hello, Emery!   ", "16x2 I2C screen "], true);
      return sc.group;
    }
    case "motor": { const md = dcDef(it.kind); return (md ? makeDcMotor(md) : makeMotor()).group; }
    case "battery": { const bd = batteryDef(it.kind); return bd ? makePowerSource(bd) : makeBattery(it.volts ?? 9); }
    case "ldr": case "pir": case "mic": return makeSensor(it.type).group;
    case "resistor": return makeResistor(new THREE.Vector3(-6, 0, 0), new THREE.Vector3(6, 0, 0), it.ohms ?? 220);
    default: {
      const pts = [new THREE.Vector3(-14, 0, 4), new THREE.Vector3(-8, 10, 0), new THREE.Vector3(0, 13, -2), new THREE.Vector3(8, 10, 0), new THREE.Vector3(14, 0, 4)];
      return makeWire(pts, "#E2464F");
    }
  }
}

/** A heart on each matrix, for the shelf picture. */
function matrixPicture(n: number): number[] {
  const heart = [0x00, 0x66, 0xff, 0xff, 0x7e, 0x3c, 0x18, 0x00];
  return [...new Array(n).fill(1), ...new Array(n).fill(heart).flat()];
}

function dispose(o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const map = (mat as THREE.MeshStandardMaterial).map;
      map?.dispose();
      mat.dispose();
    }
  });
}

/** A PNG data URL of the part, at a three-quarter view. */
export function thumbnail(it: CatalogItem): string {
  const hit = cache.get(it.id);
  if (hit) return hit;
  setup();
  const obj = model(it);
  // Lights inside LED models would wash the picture out.
  obj.traverse((x) => { if ((x as THREE.Light).isLight) x.visible = false; });
  scene!.add(obj);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const r = box.getBoundingSphere(new THREE.Sphere()).radius * 0.82 + 0.5;
  void size;
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 2000);
  const dist = r / Math.tan((30 * Math.PI) / 360) * 0.95;
  cam.position.copy(centre).add(new THREE.Vector3(0.55, 0.62, 0.95).normalize().multiplyScalar(dist));
  cam.lookAt(centre);
  renderer!.render(scene!, cam);
  const url = renderer!.domElement.toDataURL("image/png");
  scene!.remove(obj);
  dispose(obj);
  cache.set(it.id, url);
  return url;
}
