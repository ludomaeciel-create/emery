// The street: a two-lane road with a zebra crossing, where the traffic light
// on the bench runs the real one. Press Approach and a queue of cars comes;
// they stop at red (and at yellow if they can), wait behind each other, and
// go on green. People on the pavement press the crossing button and walk
// across while the cars have red, and cars never drive into them.
//
// Millimetres; the road runs along x, the crossing is at x = 0.

import * as THREE from "three";
import { canvasTex } from "./parts";
import { asphalt, makeBench, makeBuilding, makeCar, makeLamp, makePerson, makeRoundTree, makeSignal, paving, type Signal, type Walker } from "./city";

const LANE = 1600; // lane middles at z = ±LANE (cars going +x on +z)
const ROAD = 3300; // half the road's width
const WALK = 1400; // half the crossing's width
const STOP = 2600; // stop lines, this far before the crossing
const CAR_L = 4200;
const V0 = 9000; // 32 km/h
const A = 2600, B = 4500; // speeding up, braking (mm/s²)

/** "STOP" painted on the road, read by the driver coming up to the line. */
const stopWord = () =>
  canvasTex(256, 100, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = "#EDEDE6";
    c.font = "bold 92px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("STOP", w / 2, h / 2 + 4);
  });

interface Car {
  group: THREE.Group;
  dir: 1 | -1; // +1: along +x in the +z lane
  x: number; // its front, along its own way
  v: number;
  /** Speeding up (+) or braking (−), mm/s². */
  acc: number;
  waited: boolean;
}

interface Person {
  w: Walker;
  x: number;
  z: number;
  /** Which pavement it waits on now (−1 or +1), and where it is going. */
  side: number;
  crossing: boolean;
  phase: number;
  waitedFor: number;
  /** Seconds before it wants to cross again (people don't cross back and forth). */
  rest: number;
}

export class Street {
  readonly group = new THREE.Group();
  private cars: Car[] = [];
  private people: Person[] = [];
  private signals: Signal[] = [];
  private red = false;
  private yellow = false;
  private green = false;
  private seed = 0;
  /** Cars through the crossing since the last reset. */
  passed = 0;
  /** People ask for the crossing (they press the button). */
  onButton: () => void = () => {};
  private lastPress = -10;
  private t = 0;

  constructor() {
    const g = this.group;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(160000, 2 * ROAD), new THREE.MeshStandardMaterial({ map: asphalt(80, 4), roughness: 0.95 }));
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    g.add(road);
    const white = new THREE.MeshStandardMaterial({ color: "#EDEDE6", roughness: 0.8 });
    const flat = (w: number, d: number, x: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 4, z);
      m.receiveShadow = true;
      g.add(m);
    };
    // Centre line (dashed), zebra stripes, stop lines.
    for (let x = -78000; x < 78000; x += 6000) if (Math.abs(x) > WALK + STOP) flat(3000, 120, x, 0, white);
    for (let z = -ROAD + 350; z < ROAD; z += 900) flat(2 * WALK, 450, 0, z, white);
    flat(250, ROAD, -STOP - WALK + 125, LANE - 50, white);
    for (const d of [1, -1]) {
      const word = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1000), new THREE.MeshStandardMaterial({ map: stopWord(), transparent: true, roughness: 0.8 }));
      word.rotation.x = -Math.PI / 2;
      word.rotation.z = d > 0 ? -Math.PI / 2 : Math.PI / 2;
      word.position.set(d * (-STOP - WALK - 1400), 5, d * LANE);
      g.add(word);
    }
    flat(250, ROAD, STOP + WALK - 125, -LANE + 50, white);
    // Pavements with kerbs, then buildings.
    const pave = new THREE.MeshStandardMaterial({ map: paving(60, 3), roughness: 0.9 });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(160000, 150, 5000), pave);
      p.position.set(0, 75, s * (ROAD + 2500));
      p.receiveShadow = true;
      g.add(p);
      const kerb = new THREE.Mesh(new THREE.BoxGeometry(160000, 160, 160), new THREE.MeshStandardMaterial({ color: "#A9A79F", roughness: 0.9 }));
      kerb.position.set(0, 80, s * (ROAD + 80));
      g.add(kerb);
      for (let i = 0; i < 9; i++) {
        const w = 9000 + ((i * 3779) % 6000), h = 9000 + ((i * 5113 + (s > 0 ? 2000 : 0)) % 16000);
        const b = makeBuilding(w, 9000, h, i + (s > 0 ? 3 : 0));
        b.position.set(-48000 + i * 12000 + ((i * 977) % 2000), 150, s * (ROAD + 5000 + 4600));
        g.add(b);
      }
      for (let x = -40000; x <= 40000; x += 10000) {
        if (Math.abs(x) < 3000) continue;
        const tree = makeRoundTree(0.9, x / 1000);
        tree.position.set(x + 2500, 150, s * (ROAD + 1300));
        g.add(tree);
        const lamp = makeLamp();
        lamp.position.set(x - 2500, 150, s * (ROAD + 600));
        lamp.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        g.add(lamp);
      }
      const bench = makeBench();
      bench.position.set(-6500, 150, s * (ROAD + 3800));
      bench.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(bench);
    }
    // The traffic lights: one for each way, at its stop line; walk lights face the crossing.
    for (const s of [1, -1] as const) {
      // The cars' own light: on the pole, and hanging over their lane.
      const sig = makeSignal(ROAD + 450 - LANE);
      sig.group.position.set(-s * (STOP + WALK), 150, s * (ROAD + 450));
      // Car lights face the cars coming (toward −x for the +x lane), walk light faces across.
      sig.group.rotation.y = s > 0 ? Math.PI : 0;
      g.add(sig.group);
      this.signals.push(sig);
      const ped = makeSignal();
      ped.group.position.set(s * (WALK + 300), 150, s * (ROAD + 450));
      ped.group.rotation.y = s > 0 ? Math.PI : 0;
      g.add(ped.group);
      this.signals.push(ped);
    }
    // People on the pavements by the crossing.
    for (let i = 0; i < 6; i++) {
      const w = makePerson(i);
      const side = i % 2 ? 1 : -1;
      const p: Person = { w, x: -900 + (i >> 1) * 900, z: side * (ROAD + 700 + (i % 3) * 250), side, crossing: false, phase: 0, waitedFor: 0, rest: i * 2.5 };
      g.add(w.group);
      this.people.push(p);
    }
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m !== road) m.castShadow = true;
    });
    this.place();
  }

  /** The bench's lights. */
  setLights(red: boolean, yellow: boolean, green: boolean) {
    this.red = red;
    this.yellow = yellow;
    this.green = green;
    for (const s of this.signals) {
      s.set(red, yellow, green);
      s.walk(this.walkOn());
    }
  }

  /** People may walk only while the cars have red. */
  private walkOn() {
    return this.red && !this.green;
  }

  /** Send a queue of cars: five this way, three the other. */
  approach() {
    for (let i = 0; i < 5; i++) this.addCar(1, -32000 - i * 8000);
    for (let i = 0; i < 3; i++) this.addCar(-1, -36000 - i * 9000);
  }

  private addCar(dir: 1 | -1, x: number) {
    const last = this.cars.filter((c) => c.dir === dir).reduce((m, c) => Math.min(m, c.x), Infinity);
    x = Math.min(x, last - CAR_L - 6000);
    const group = makeCar(this.seed++);
    group.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    this.group.add(group);
    this.cars.push({ group, dir, x, v: V0 * 0.8, acc: 0, waited: false });
  }

  reset() {
    for (const c of this.cars) this.group.remove(c.group);
    this.cars = [];
    this.passed = 0;
    for (const [i, p] of this.people.entries()) {
      p.side = i % 2 ? 1 : -1;
      p.x = -900 + (i >> 1) * 900;
      p.z = p.side * (ROAD + 700 + (i % 3) * 250);
      p.crossing = false;
      p.rest = i * 2.5;
    }
    this.place();
  }

  /** Someone is on the crossing (cars must wait). */
  private crossingBusy() {
    return this.people.some((p) => p.crossing && Math.abs(p.z) < ROAD + 200);
  }

  step(dt: number) {
    if (dt <= 0) return;
    this.t += dt;
    const line = -STOP - WALK; // the stop line, along the car's own way
    for (const c of this.cars) {
      // What is ahead: the car in front, or the stop line when it must stop.
      const ahead = this.cars.filter((o) => o.dir === c.dir && o.x > c.x).reduce<Car | null>((m, o) => (!m || o.x < m.x ? o : m), null);
      let gap = ahead ? ahead.x - CAR_L - c.x : Infinity;
      let lead = ahead ? ahead.v : V0;
      const before = c.x <= line + 50;
      if (before) {
        const toLine = line - c.x;
        const canStop = toLine > (c.v * c.v) / (2 * B) - 300;
        const mustStop = this.red || (this.yellow && canStop) || this.crossingBusy();
        if (mustStop && toLine < gap) {
          gap = Math.max(1, toLine + 1800); // stop just before the line
          lead = 0;
        }
      }
      // The car-following rule real traffic models use (IDM): keep a safe gap.
      const want = 2000 + c.v * 1.2 + (c.v * (c.v - lead)) / (2 * Math.sqrt(A * B));
      let acc = A * (1 - (c.v / V0) ** 4 - (Math.max(0, want) / Math.max(1, gap)) ** 2);
      acc = Math.max(-3 * B, acc);
      c.v = Math.max(0, c.v + acc * dt);
      c.acc = acc;
      if (c.v < 200) c.waited = true;
      const was = c.x;
      c.x += c.v * dt;
      if (was < WALK && c.x >= WALK) this.passed++;
    }
    // Off the far end: gone.
    for (const c of this.cars.filter((c) => c.x > 60000)) this.group.remove(c.group);
    this.cars = this.cars.filter((c) => c.x <= 60000);
    // People: wait at the kerb, press the button, cross while it's walk.
    const walk = this.walkOn();
    for (const p of this.people) {
      if (!p.crossing) {
        p.phase = 0;
        if (p.rest > 0) {
          p.rest -= dt;
          continue;
        }
        p.waitedFor += dt;
        if (walk && this.carsClear()) {
          p.crossing = true;
          p.waitedFor = 0;
        } else if (!walk && p.waitedFor > 4 && this.t - this.lastPress > 15) {
          this.lastPress = this.t;
          this.onButton();
        }
        p.phase = 0;
        continue;
      }
      // Walk across to the far pavement (hurry if the light changes).
      const target = -p.side * (ROAD + 700);
      const speed = walk ? 1400 : 2200;
      const d = target - p.z;
      const stepZ = Math.sign(d) * Math.min(Math.abs(d), speed * dt);
      p.z += stepZ;
      p.phase += speed * dt * 0.006;
      if (Math.abs(target - p.z) < 1) {
        p.crossing = false;
        p.side = -p.side;
        p.waitedFor = 0;
        p.rest = 10 + Math.random() * 15;
      }
    }
    this.place();
  }

  /** No car is on the crossing or about to drive onto it. */
  private carsClear() {
    return !this.cars.some((c) => c.x > -STOP - WALK + 100 && c.x - CAR_L < WALK + 200 && c.v > 300) && !this.cars.some((c) => c.x > -WALK && c.x - CAR_L < WALK);
  }

  private place() {
    for (const c of this.cars) {
      // Its front at c.x along its way; the model's middle is half a car behind.
      const mid = c.x - CAR_L / 2;
      c.group.position.set(c.dir * mid, 0, c.dir * LANE);
      c.group.rotation.y = c.dir > 0 ? 0 : Math.PI;
      const tail = c.group.userData.tail as THREE.MeshBasicMaterial | undefined;
      tail?.color.set(c.v < 300 || c.acc < -600 ? "#FF2020" : "#4A0A0C");
    }
    for (const p of this.people) {
      p.w.group.position.set(p.x, Math.abs(p.z) > ROAD ? 150 : 0, p.z);
      p.w.group.rotation.y = p.crossing ? (p.side > 0 ? Math.PI / 2 : -Math.PI / 2) : p.side > 0 ? Math.PI / 2 : -Math.PI / 2;
      p.w.walk(p.phase);
    }
  }

  /** The first car of the queue coming this way (for the cameras). */
  leadCar(): { x: number; z: number } | null {
    const mine = this.cars.filter((c) => c.dir === 1 && c.x < 30000).sort((a, b) => b.x - a.x);
    const c = mine.find((c) => c.x < WALK + 6000) ?? mine[0];
    return c ? { x: c.x - CAR_L / 2, z: LANE } : null;
  }

  state() {
    const waiting = this.cars.filter((c) => c.v < 300 && c.x < WALK).length;
    return {
      cars: this.cars.length,
      waiting,
      passed: this.passed,
      crossing: this.people.filter((p) => p.crossing).length,
      ranRed: 0,
    };
  }
}
