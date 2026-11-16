// Flight of a quadcopter (an F450 on 3S): a rigid body pushed up by four
// props, steered by a flight controller that keeps it level and turns stick
// inputs into motor commands — exactly as a real one does. The controller
// assumes the standard motor order (quad X: M1 front-right, M2 rear-left,
// M3 front-left, M4 rear-right). If the wires send M1 to another arm, its
// corrections push the wrong way and the drone flips on take-off, like a real one.
//
// Metres, seconds, newtons. Body axes: x forward, y up, z right.

import * as THREE from "three";

export type Arm = "FR" | "FL" | "RL" | "RR";
export type Out = "M1" | "M2" | "M3" | "M4";

const L = 0.159; // arm offset along x and z
const POS: Record<Arm, [number, number]> = { FR: [L, L], FL: [L, -L], RL: [-L, -L], RR: [-L, L] };
/** Which way each prop turns (seen from above): anticlockwise ones twist the frame clockwise. */
const CW: Record<Arm, boolean> = { FR: false, RL: false, FL: true, RR: true };
/** What the controller believes each output drives. */
const ASSUMED: Record<Out, Arm> = { M1: "FR", M2: "RL", M3: "FL", M4: "RR" };

const MASS = 1.25, G = 9.81, T_MAX = 8.5, K_YAW = 0.016;
const I = new THREE.Vector3(0.018, 0.03, 0.018); // inertia about x (roll), y (yaw), z (pitch)
const MAX_TILT = 0.3, MAX_CLIMB = 1.4, MAX_YAW_RATE = 1.6;

export interface Sticks {
  /** −1…1 each: climb (up/down), forward, right, turn right. */
  climb: number;
  forward: number;
  right: number;
  turn: number;
  /** Fast mode: lean further, climb faster (like a racing quad's sport mode). */
  sport?: boolean;
}

export type FlightState = "landed" | "flying" | "crashed";

export class QuadFlight {
  pos = new THREE.Vector3(0, 0, 0);
  vel = new THREE.Vector3();
  q = new THREE.Quaternion();
  w = new THREE.Vector3(); // body angular velocity
  armed = false;
  state: FlightState = "landed";
  /** Thrust of each arm now, N (the motors lag their command a little). */
  thrust: Record<Arm, number> = { FR: 0, FL: 0, RL: 0, RR: 0 };
  /** What the wiring does: output → the arm it actually reaches (null: not wired). */
  wiring: Record<Out, Arm | null> = { ...ASSUMED };
  private climbI = 0;
  /** Small gusts of air: a real drone is never perfectly balanced. */
  private gust = new THREE.Vector3();

  /** Back on the ground (or on a roof, at height `y`), still, disarmed. */
  reset(x: number, z: number, y = 0) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.q.identity();
    this.w.set(0, 0, 0);
    this.armed = false;
    this.state = "landed";
    this.climbI = 0;
    for (const a of Object.keys(this.thrust) as Arm[]) this.thrust[a] = 0;
  }

  /** Roll (right side down +), pitch (nose up +), heading (turned right +), in radians. */
  attitude() {
    const e = new THREE.Euler().setFromQuaternion(this.q, "YZX");
    return { roll: e.x, pitch: e.z, heading: -e.y };
  }

  arm(on: boolean) {
    if (on && (this.state !== "landed" || this.tilt() > 0.2)) return false;
    this.armed = on;
    if (!on) this.climbI = 0;
    return true;
  }

  private tilt() {
    return new THREE.Vector3(0, 1, 0).applyQuaternion(this.q).angleTo(new THREE.Vector3(0, 1, 0));
  }

  /**
   * One step of `dt` seconds. `blocked(x, y, z)` says if that point (m) is inside a wall or a box;
   * `floor(x, y, z)` is the height of what is under it (the ground, a roof, a car…).
   */
  step(dt: number, sticks: Sticks, blocked: (x: number, y: number, z: number) => boolean, floor: (x: number, y: number, z: number) => number = () => 0) {
    if (this.state === "crashed") return;
    const { roll, pitch } = this.attitude();
    // ─ The flight controller ─
    const cmd: Record<Out, number> = { M1: 0, M2: 0, M3: 0, M4: 0 };
    if (this.armed) {
      const hover = (MASS * G) / 4;
      const vy = this.vel.y;
      const climbErr = sticks.climb * (sticks.sport ? 4 : MAX_CLIMB) - vy;
      this.climbI = Math.max(-2, Math.min(2, this.climbI + climbErr * dt));
      const tiltComp = 1 / Math.max(0.5, Math.cos(roll) * Math.cos(pitch));
      const base = this.state === "landed" && sticks.climb <= 0 ? 0.6 : (hover + 1.6 * climbErr + 0.8 * this.climbI) * tiltComp;
      // Body torques wanted: level out, lean with the sticks, turn at the asked rate.
      const maxTilt = sticks.sport ? 0.62 : MAX_TILT;
      const tx = 2.4 * (sticks.right * maxTilt - roll) - 0.32 * this.w.x;
      const tz = 2.4 * (-sticks.forward * maxTilt - pitch) - 0.32 * this.w.z;
      const ty = 0.25 * (-sticks.turn * MAX_YAW_RATE - this.w.y);
      for (const m of ["M1", "M2", "M3", "M4"] as Out[]) {
        const [px, pz] = POS[ASSUMED[m]];
        // Roll torque comes from thrust on the left (−z) side, pitch from the front (+x),
        // yaw from the props' twist (clockwise props push the frame +y).
        const t = base + (-Math.sign(pz) * tx) / (4 * L) + (Math.sign(px) * tz) / (4 * L) + ((CW[ASSUMED[m]] ? 1 : -1) * ty) / (4 * K_YAW);
        cmd[m] = Math.max(0.05, Math.min(T_MAX, t));
      }
    }
    // ─ The motors: each output's command goes to whatever arm it is wired to ─
    const want: Record<Arm, number> = { FR: 0, FL: 0, RL: 0, RR: 0 };
    for (const m of ["M1", "M2", "M3", "M4"] as Out[]) {
      const a = this.wiring[m];
      if (a) want[a] = this.armed ? cmd[m] : 0;
    }
    for (const a of Object.keys(want) as Arm[]) this.thrust[a] += (want[a] - this.thrust[a]) * Math.min(1, dt / 0.05);
    // ─ The physics ─
    const torque = new THREE.Vector3();
    let total = 0;
    for (const a of Object.keys(POS) as Arm[]) {
      const [px, pz] = POS[a], f = this.thrust[a];
      total += f;
      torque.x += -pz * f;
      torque.z += px * f;
      torque.y += (CW[a] ? 1 : -1) * K_YAW * f;
    }
    if (this.state === "flying") {
      const r = () => (Math.random() - 0.5) * 2;
      this.gust.x += (r() * 0.06 - this.gust.x) * Math.min(1, dt * 3);
      this.gust.z += (r() * 0.06 - this.gust.z) * Math.min(1, dt * 3);
      this.gust.y += (r() * 0.02 - this.gust.y) * Math.min(1, dt * 3);
      torque.add(this.gust);
    }
    const ground = floor(this.pos.x, this.pos.y + 0.01, this.pos.z);
    const onGround = this.pos.y <= ground + 0.001;
    if (onGround && this.state !== "flying") torque.set(0, 0, 0);
    this.w.x += (torque.x / I.x - 0.5 * this.w.x) * dt;
    this.w.y += (torque.y / I.y - 1.5 * this.w.y) * dt;
    this.w.z += (torque.z / I.z - 0.5 * this.w.z) * dt;
    if (onGround && this.state !== "flying") this.w.set(0, 0, 0);
    const spin = new THREE.Quaternion().setFromAxisAngle(this.w.clone().normalize(), this.w.length() * dt);
    if (this.w.lengthSq() > 0) this.q.multiply(spin).normalize();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.q);
    // Air holds it back. In fast mode a little less (the frame is trimmed for speed): about 25 m/s.
    const k = sticks.sport ? 0.3 : 1.1;
    const drag = new THREE.Vector3(this.vel.x * k, this.vel.y * 0.6, this.vel.z * k);
    const acc = up.multiplyScalar(total / MASS).add(new THREE.Vector3(0, -G, 0)).sub(drag);
    this.vel.addScaledVector(acc, dt);
    const next = this.pos.clone().addScaledVector(this.vel, dt);
    const below = floor(next.x, this.pos.y + 0.05, next.z);
    if (next.y <= below) {
      // Touching the floor (or a roof, a car…): a soft landing is fine; tipped over, fast down or fast sideways is a crash.
      const hard = this.vel.y < -2.5 || this.tilt() > 0.9 || Math.hypot(this.vel.x, this.vel.z) > 3.5;
      next.y = below;
      this.vel.set(0, 0, 0);
      if (this.state === "flying") {
        this.state = hard ? "crashed" : "landed";
        if (!hard) this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -this.attitude().heading);
      }
      if (this.state === "crashed") this.armed = false;
    } else if (next.y > below + 0.02) this.state = "flying";
    if (this.state === "flying" && blocked(next.x, next.y, next.z)) {
      this.state = "crashed";
      this.armed = false;
      this.vel.set(0, 0, 0);
      return;
    }
    this.pos.copy(next);
    if (this.state === "flying" && this.tilt() > 1.6) {
      // Upside down: nothing can save it now.
      this.armed = false;
    }
  }
}
