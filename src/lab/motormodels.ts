// 3D models for the DC motor kinds (motors.ts): plain cans with a fan or a
// pulley, gear motors with their gearbox and a turning hub, vibration motors
// and coreless motors with a small propeller. The leads always end at the same
// two points as the lab's first motor, so wiring works for every kind.

import * as THREE from "three";
import { box, cyl, shadowed, std, type Motor, type ServoLook } from "./parts";
import { SERVO_SCALE, type DcDef, type ServoDef } from "./motors";

const METAL = () => std("#C9CED4", { metalness: 0.85, roughness: 0.28 });
const BRASS = () => std("#C8A443", { metalness: 0.9, roughness: 0.3 });

function lead(g: THREE.Group, pts: [number, number, number][], color: string) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.55, 6), std(color, { roughness: 0.45 })));
}

/** A part that spins with the speed it is given (turns per second). */
function spinner(g: THREE.Group, rotor: THREE.Object3D, axis: "x" | "y" | "z", shake?: THREE.Object3D): Motor {
  let speed = 0, shown = 0, raf = 0, last = 0;
  const home = shake?.position.clone();
  const spin = (now: number) => {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    shown += (speed - shown) * Math.min(1, dt * 3); // spins up and down like a real motor
    rotor.rotation[axis] -= shown * Math.PI * 2 * dt;
    if (shake && home) {
      const a = Math.min(1, shown / 8) * 0.5;
      shake.position.set(home.x + (Math.random() - 0.5) * a, home.y + (Math.random() - 0.5) * a, home.z + (Math.random() - 0.5) * a);
    }
    if (speed > 0 || shown > 0.05) raf = requestAnimationFrame(spin);
    else {
      raf = 0;
      last = 0;
      if (shake && home) shake.position.copy(home);
    }
  };
  return {
    group: g,
    setSpeed(rps) {
      speed = rps;
      if (rps > 0 && !raf) raf = requestAnimationFrame(spin);
    },
  };
}

export function makeDcMotor(d: DcDef): Motor {
  const g = new THREE.Group();
  if (d.vib === "coin") return coin(g, d);
  if (d.group === "fan" || d.group === "pump" || d.group === "sol" || d.group === "linear") return load(g, d);
  const r = d.dia / 2;
  const y = r + 2.5; // axis height: the can sits in a small cradle
  const back = 14; // back of the can; the tabs and leads are behind it
  const front = back - d.len;
  // Cradle.
  box(g, Math.max(10, d.dia * 0.9), 2.5, Math.min(d.len, 26), std("#2B2F35", { roughness: 0.6 }), 0, 1.25, back - Math.min(d.len, 26) / 2, 0.6);
  // The can, on its side along z.
  const canMat = d.group === "coreless" ? std("#2B2F35", { metalness: 0.5, roughness: 0.35 }) : d.kind === "dc_scooter" ? std("#1B1C1F", { roughness: 0.5 }) : METAL();
  cyl(g, r, d.len, canMat, 0, y, back - d.len / 2, 32).rotation.x = Math.PI / 2;
  // Rear cap: plastic on small motors, darker on big ones.
  cyl(g, r * 0.86, 1.6, std(d.dia >= 36 ? "#3A3D42" : "#E8E1D4", { roughness: 0.6 }), 0, y, back + 0.6, 32).rotation.x = Math.PI / 2;
  if (d.dia >= 36) for (const a of [0, 1, 2, 3]) cyl(g, 1.2, 1, std("#1B1C1F"), Math.cos(a * 1.57 + 0.78) * r * 0.6, y + Math.sin(a * 1.57 + 0.78) * r * 0.6, back + 1.5, 10).rotation.x = Math.PI / 2;
  const tx = Math.min(3, r * 0.5);
  for (const x of [-tx, tx]) box(g, Math.min(1.6, r * 0.3), Math.min(3, r * 0.5), 0.4, BRASS(), x, y, back + 1.6);
  lead(g, [[-tx, y, back + 2], [-3, Math.max(y - 2, 3), 18], [-3, 2, 22], [-3, 1.2, 26]], "#D62F3A");
  lead(g, [[tx, y, back + 2], [3, Math.max(y - 2, 3), 18], [3, 2, 22], [3, 1.2, 26]], "#1B1C1F");

  let z = front; // where the next piece starts, going forward (−z)
  if (d.box) {
    // The gearbox in front of the can.
    const gb = {
      n20: [12, 10, 9, "#D9B65A", "box"],
      ga12: [12, 10, 9, "#D9B65A", "box"],
      ga25: [25, 25, 22, "#D9B65A", "round"],
      gb37: [37, 37, 26, "#C9CED4", "round"],
      worm: [32, 26, 30, "#2B2F35", "box"],
    }[d.box] as [number, number, number, string, "box" | "round"];
    const [w, h, len, col, shape] = gb;
    const gm = std(col, { metalness: 0.75, roughness: 0.35 });
    if (shape === "round") cyl(g, w / 2, len, gm, 0, y, z - len / 2, 32).rotation.x = Math.PI / 2;
    else box(g, w, h, len, gm, 0, d.box === "worm" ? y + 3 : y, z - len / 2, 0.8);
    // Screws on the face.
    for (const a of [0, 1]) cyl(g, 0.9, 0.6, std("#8A9097", { metalness: 0.8 }), (a ? 1 : -1) * w * 0.32, y, z - len - 0.2, 10).rotation.x = Math.PI / 2;
    z -= len;
    // Output: on a worm box the shaft comes out of the side, up high.
    const sy = d.box === "worm" ? y + 9 : y;
    const shaftR = d.box === "n20" || d.box === "ga12" ? 1.5 : d.box === "gb37" ? 3 : 2;
    cyl(g, shaftR, 8, METAL(), 0, sy, z - 4, 12).rotation.x = Math.PI / 2;
    // A hub with one white mark, so you can see it turn slowly.
    const hub = new THREE.Group();
    hub.position.set(0, sy, z - 8);
    const hr = Math.max(5, w * 0.42);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 3, 28).rotateX(Math.PI / 2), std("#E2464F", { roughness: 0.5 }));
    const mark = new THREE.Mesh(new THREE.BoxGeometry(1.6, hr * 0.85, 3.2), std("#F4F4F2"));
    mark.position.y = hr * 0.45;
    hub.add(disc, mark);
    g.add(hub);
    shadowed(g);
    return spinner(g, hub, "z");
  }
  // Plain motors: a shaft, then a fan (small), a propeller (coreless),
  // an off-centre weight (vibration) or a pulley (big).
  const shaftR = Math.max(0.6, Math.min(2.5, d.dia / 16));
  cyl(g, shaftR, 6, METAL(), 0, y, z - 3, 12).rotation.x = Math.PI / 2;
  const rotor = new THREE.Group();
  rotor.position.set(0, y, z - 6);
  if (d.group === "vib") {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.4, r * 1.4, Math.max(2, r * 0.8), 20, 1, false, 0, Math.PI).rotateX(Math.PI / 2), std("#B8BEC4", { metalness: 0.9, roughness: 0.3 }));
    rotor.add(w);
  } else if (d.group === "coreless") {
    const mat = std("#E2464F", { roughness: 0.45, side: THREE.DoubleSide });
    for (const a of [0, Math.PI]) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(4, 15, 0.5), mat);
      blade.position.y = 7.5;
      blade.rotation.y = 0.35;
      const arm = new THREE.Group();
      arm.rotation.z = a;
      arm.add(blade);
      rotor.add(arm);
    }
    rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3, 12).rotateX(Math.PI / 2), mat));
  } else if (d.dia >= 36) {
    const pul = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, 6, 28).rotateX(Math.PI / 2), std("#8A9097", { metalness: 0.8, roughness: 0.3 }));
    const mark = new THREE.Mesh(new THREE.BoxGeometry(2, r * 0.5, 6.2), std("#F4F4F2"));
    mark.position.y = r * 0.28;
    rotor.add(pul, mark);
  } else {
    const mat = std("#E2464F", { roughness: 0.45, side: THREE.DoubleSide });
    const len = Math.max(10, r * 1.3);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(len * 0.42, len, 0.8), mat);
      blade.position.y = len * 0.58;
      blade.rotation.y = 0.45;
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI * 2) / 3;
      arm.add(blade);
      rotor.add(arm);
    }
    rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3, 16).rotateX(Math.PI / 2), mat));
  }
  g.add(rotor);
  shadowed(g);
  // Vibration motors shake the whole part as they spin.
  if (d.group === "vib") {
    const inner = new THREE.Group();
    while (g.children.length) inner.add(g.children[0]);
    g.add(inner);
    return spinner(g, rotor, "z", inner);
  }
  return spinner(g, rotor, "z");
}

/** A coin vibration motor: a flat metal disc on a little foam pad. */
function coin(g: THREE.Group, d: DcDef): Motor {
  const inner = new THREE.Group();
  g.add(inner);
  const r = d.dia / 2;
  box(inner, d.dia + 3, 1.5, d.dia + 3, std("#2B2F35", { roughness: 0.8 }), 0, 0.75, 8, 0.5);
  const disc = cyl(inner, r, d.len, METAL(), 0, 1.5 + d.len / 2, 8, 32);
  cyl(inner, r * 0.5, 0.2, std("#E2464F"), 0, 1.6 + d.len, 8, 20); // red dot: the spinning side
  lead(inner, [[-1, 1.8, 8 + r], [-3, 1.6, 18], [-3, 1.2, 26]], "#D62F3A");
  lead(inner, [[1, 1.8, 8 + r], [3, 1.6, 18], [3, 1.2, 26]], "#1B1C1F");
  shadowed(g);
  return spinner(g, disc, "y", inner);
}

/** The servo builder's look for a servo kind. */
export function servoLook(s: ServoDef): ServoLook {
  return { scale: SERVO_SCALE[s.size], color: s.color, label: s.pn.replace(" 360°", ""), speed: s.speed, continuous: s.group === "servo360" };
}

/** Fans, pumps, solenoids and linear actuators: two leads like every DC motor. */
function load(g: THREE.Group, d: DcDef): Motor {
  const wires = (y: number, z: number) => {
    lead(g, [[-1.5, y, z], [-3, Math.max(2, y - 2), 18], [-3, 2, 22], [-3, 1.2, 26]], "#D62F3A");
    lead(g, [[1.5, y, z], [3, Math.max(2, y - 2), 18], [3, 2, 22], [3, 1.2, 26]], "#1B1C1F");
  };
  if (d.group === "fan") {
    const s = d.dia, blower = d.kind.includes("blower");
    const frame = std("#1B1C1F", { roughness: 0.55 });
    const y = s / 2 + 1;
    // Standing up, facing you; four corner posts and a round duct.
    const duct = new THREE.Mesh(new THREE.TorusGeometry(s * 0.45, s * 0.05, 8, 32), frame);
    duct.position.set(0, y, 0);
    g.add(duct);
    if (!blower) for (const [x, yy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, s * 0.12, s * 0.12, d.len, frame, x * s * 0.44, y + yy * s * 0.44, 0);
    const rotor = new THREE.Group();
    rotor.position.set(0, y, 1);
    rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(s * 0.16, s * 0.16, d.len * 0.6, 20).rotateX(Math.PI / 2), frame));
    for (let i = 0; i < 7; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(s * 0.14, s * 0.27, 0.8), frame);
      blade.position.y = s * 0.28;
      blade.rotation.y = 0.5;
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI * 2) / 7;
      arm.add(blade);
      rotor.add(arm);
    }
    g.add(rotor);
    wires(3, d.len / 2);
    shadowed(g);
    return spinner(g, rotor, "z");
  }
  if (d.group === "pump") {
    const r = d.dia / 2;
    const body = std(d.kind.includes("sub") ? "#1B1C1F" : "#2B2F35", { roughness: 0.5 });
    cyl(g, r, d.len, body, 0, r, -d.len / 2 + 6, 28).rotation.x = Math.PI / 2;
    // Outlet nozzle (and inlet on diaphragm pumps).
    cyl(g, r * 0.22, r * 1.2, std("#E9E6DF"), 0, r * 2 + r * 0.5, -d.len + 12, 16);
    if (!d.kind.includes("sub")) cyl(g, r * 0.22, r * 1.2, std("#E9E6DF"), r * 0.6, r * 2 + r * 0.5, -d.len + 12, 16);
    const marker = new THREE.Mesh(new THREE.BoxGeometry(r * 0.4, 0.5, r * 0.4), std("#3B82F6"));
    marker.position.set(0, r * 2 + r * 1.15, -d.len + 12);
    g.add(marker);
    wires(r * 0.6, 6);
    shadowed(g);
    return spinner(g, marker, "y");
  }
  // Solenoid or linear actuator: a body and a rod that moves when powered.
  const lin = d.group === "linear";
  const w = lin ? 30 : d.dia, len = lin ? 60 : d.len;
  box(g, w, w * 0.8, len, std(lin ? "#B8BEC4" : "#8A9097", { metalness: lin ? 0.6 : 0.5, roughness: 0.4 }), 0, w * 0.4, -len / 2 + 6, 1);
  const travel = lin ? Math.min(60, d.len - 100) : 8;
  const rod = cyl(g, lin ? 4 : 2.5, lin ? travel + 10 : 14, std("#C8CDD2", { metalness: 0.9, roughness: 0.25 }), 0, w * 0.4, -len + 6 - (lin ? 5 : 4), 16);
  rod.rotation.x = Math.PI / 2;
  const home = rod.position.z;
  wires(w * 0.3, 6);
  shadowed(g);
  let on = 0, raf = 0;
  const step = () => {
    const target = on > 0 ? 1 : 0;
    const k = (rod.userData.k ?? 0) + Math.sign(target - (rod.userData.k ?? 0)) * (lin ? 0.01 : 0.25);
    rod.userData.k = Math.max(0, Math.min(1, k));
    // A solenoid pulls its rod in; an actuator pushes it out.
    rod.position.z = home + (lin ? -1 : 1) * rod.userData.k * travel;
    raf = Math.abs(target - rod.userData.k) > 0.001 ? requestAnimationFrame(step) : 0;
  };
  return {
    group: g,
    setSpeed(rps) {
      on = rps > 0 ? 1 : 0;
      if (!raf) raf = requestAnimationFrame(step);
    },
  };
}
