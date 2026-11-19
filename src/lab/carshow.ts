// The finale of the robot car's Build guide: the parts leave the bench and
// come together on the chassis, the way they sit on the real car, and then the
// car drives on the desk and turns away from boxes, the way its code does
// (closer than 25 cm: stop, back up, spin, go on). A preview, not the
// simulator: the Test room runs the real code.

import * as THREE from "three";
import { makeBattery, makeDriver, makeGear, makeSonar, makeUno, type Motor } from "./parts";
import type { Circuit } from "./model";

const TRACK = 132; // mm between the wheels
const SPEED = 330; // mm/s, a little slower than the real car so the eye can follow
const TOO_CLOSE = 250; // mm, as in robot_car.ino
const AREA = 560; // the car stays within this distance of the start

interface Flyer {
  obj: THREE.Object3D;
  from: THREE.Vector3;
  fromRot: number;
  to: THREE.Vector3;
  toRot: number;
  t0: number;
}

export class CarShow {
  readonly group = new THREE.Group();
  private car = new THREE.Group();
  private plate: THREE.Mesh;
  private wheels: Motor[] = [];
  private boxes: THREE.Box3[] = [];
  private flyers: Flyer[] = [];
  private raf = 0;
  private t0 = 0;
  private last = 0;
  private state: { mode: "fwd" | "stop" | "back" | "spin"; until: number; dir: number } = { mode: "fwd", until: 0, dir: 1 };
  private start = new THREE.Vector3();
  /** Called every frame (the 3D view must draw). */
  onFrame: () => void = () => {};
  /** Where the car is now, for the camera. */
  get position() {
    return this.car.position;
  }

  /** `flat`: the finished circuit as it sits on the bench; the car is put together at (x, z). */
  constructor(flat: Circuit, x: number, z: number) {
    this.start.set(x, 0, z);
    this.car.position.copy(this.start);
    this.group.add(this.car);
    this.plate = new THREE.Mesh(new THREE.BoxGeometry(210, 3, 140), new THREE.MeshPhysicalMaterial({ color: "#DDEAF5", transparent: true, opacity: 0.5, roughness: 0.15 }));
    this.plate.position.set(45, 46, 0);
    this.plate.scale.setScalar(0.001);
    this.car.add(this.plate);
    const caster = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 18, 14), new THREE.MeshStandardMaterial({ color: "#C8CDD2", metalness: 0.8, roughness: 0.25 }));
    ball.position.y = 10;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 26, 16), new THREE.MeshStandardMaterial({ color: "#222" }));
    post.position.y = 32;
    caster.add(ball, post);
    caster.position.set(115, 0, 0);
    caster.scale.setScalar(0.001);
    this.car.add(caster);

    // Each part starts where it lies on the bench, and has its place on the car.
    const left = makeGear(), right = makeGear();
    this.wheels = [left, right];
    const parts: { id: string; obj: THREE.Object3D; to: [number, number, number]; rot: number }[] = [
      { id: "left", obj: left.group, to: [6, 0, -66], rot: Math.PI / 2 },
      { id: "right", obj: right.group, to: [-6, 0, 66], rot: -Math.PI / 2 },
      { id: "uno", obj: makeUno().group, to: [-25, 47.5, 0], rot: Math.PI / 2 },
      { id: "drv", obj: makeDriver(), to: [60, 44, -32], rot: 0 },
      { id: "bat", obj: makeBattery(6), to: [65, 47.5, 38], rot: Math.PI / 2 },
      { id: "sonar", obj: makeSonar(), to: [142, 47.5, 0], rot: Math.PI / 2 },
    ];
    const now = performance.now();
    parts.forEach((p, i) => {
      const at = flat.parts.find((q) => q.id === p.id);
      const from = at ? new THREE.Vector3(at.x - x, p.id === "sonar" ? 18 : 0, at.z - z) : new THREE.Vector3(...p.to).add(new THREE.Vector3(0, 120, 0));
      p.obj.position.copy(from);
      p.obj.rotation.y = at ? (at.rot * Math.PI) / 2 : p.rot;
      this.car.add(p.obj);
      this.flyers.push({ obj: p.obj, from, fromRot: p.obj.rotation.y, to: new THREE.Vector3(...p.to), toRot: p.rot, t0: now + 900 + i * 420 });
    });
    this.flyers.push({ obj: caster, from: new THREE.Vector3(115, 0, 0), fromRot: 0, to: new THREE.Vector3(115, 0, 0), toRot: 0, t0: now + 600 });

    // Three cardboard boxes in its way.
    const card = new THREE.MeshStandardMaterial({ color: "#B88A55", roughness: 0.9 });
    const tape = new THREE.MeshStandardMaterial({ color: "#D9C39A", roughness: 0.7 });
    for (const [bx, bz] of [[430, -20], [-300, 300], [40, -420]]) {
      const b = new THREE.Group();
      const m = new THREE.Mesh(new THREE.BoxGeometry(130, 100, 130), card);
      m.position.y = 50;
      const t = new THREE.Mesh(new THREE.BoxGeometry(132, 1, 26), tape);
      t.position.y = 100.6;
      b.add(m, t);
      b.position.set(x + bx, 0, z + bz);
      b.scale.setScalar(0.001);
      this.group.add(b);
      this.flyers.push({ obj: b, from: b.position.clone(), fromRot: 0, to: b.position.clone(), toRot: 0, t0: now + 3600 });
      this.boxes.push(new THREE.Box3(new THREE.Vector3(x + bx - 65, 0, z + bz - 65), new THREE.Vector3(x + bx + 65, 100, z + bz + 65)));
    }
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.castShadow = m.receiveShadow = true;
      if ((o as THREE.Light).isLight) o.visible = false;
    });
    this.t0 = now;
    this.raf = requestAnimationFrame(this.tick);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    for (const w of this.wheels) w.setSpeed(0);
    this.group.removeFromParent();
  }

  /** The car drives once everything is in place. */
  get driving() {
    return performance.now() - this.t0 > 5000;
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0;
    this.last = now;
    // Coming together.
    const k0 = Math.min(1, (now - this.t0 - 300) / 700);
    if (k0 > 0) this.plate.scale.setScalar(Math.max(0.001, 1 - Math.pow(1 - k0, 3)));
    for (const f of this.flyers) {
      const k = Math.min(1, Math.max(0, (now - f.t0) / 900));
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      if (f.from.equals(f.to)) {
        if (k > 0) f.obj.scale.setScalar(Math.max(0.001, e));
        continue;
      }
      f.obj.position.lerpVectors(f.from, f.to, e);
      f.obj.position.y += 70 * Math.sin(Math.PI * e);
      f.obj.rotation.y = f.fromRot + (f.toRot - f.fromRot) * e;
    }
    if (this.driving) this.drive(now, dt);
    this.onFrame();
  };

  /** How far the sensor sees ahead: the nearest box, or the edge of the play area. */
  private ahead(): number {
    const yaw = this.car.rotation.y;
    const dir = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const eye = this.car.position.clone().addScaledVector(dir, 150);
    eye.y = 50;
    const ray = new THREE.Ray(eye, dir);
    let best = 4000;
    for (const b of this.boxes) {
      const hit = ray.intersectBox(b, new THREE.Vector3());
      if (hit) best = Math.min(best, hit.distanceTo(eye));
    }
    // The edge of the area: where the ray leaves the circle around the start.
    const o = eye.clone().sub(this.start).setY(0);
    const bq = o.dot(dir), c = o.lengthSq() - AREA * AREA;
    const exit = -bq + Math.sqrt(Math.max(0, bq * bq - c));
    return Math.min(best, Math.max(0, exit));
  }

  private drive(now: number, dt: number) {
    const s = this.state;
    let vl = 0, vr = 0;
    if (s.mode === "fwd") {
      if (this.ahead() < TOO_CLOSE) Object.assign(s, { mode: "stop", until: now + 150 });
      else vl = vr = SPEED;
    }
    if (s.mode === "stop" && now > s.until) Object.assign(s, { mode: "back", until: now + 450 });
    if (s.mode === "back") {
      vl = vr = -SPEED;
      if (now > s.until) Object.assign(s, { mode: "spin", until: now + 520, dir: Math.random() < 0.5 ? 1 : -1 });
    }
    if (s.mode === "spin") {
      vl = SPEED * s.dir;
      vr = -SPEED * s.dir;
      if (now > s.until) s.mode = "fwd";
    }
    const v = (vl + vr) / 2, w = (vr - vl) / TRACK;
    this.car.rotation.y += w * dt;
    const yaw = this.car.rotation.y;
    this.car.position.x += Math.cos(yaw) * v * dt;
    this.car.position.z -= Math.sin(yaw) * v * dt;
    this.wheels[0].setSpeed(vl / (Math.PI * 65));
    this.wheels[1].setSpeed(-vr / (Math.PI * 65));
  }
}
