// Motors and servos: the real parts people buy, each simulated with its own
// ratings. DC, gear, vibration and coreless motors are kinds of the lab's DC
// "motor" part (two leads); servos are kinds of the "servo" part (3 wires).
// Numbers are typical datasheet values at the rated voltage, rounded.

export type MotorGroup = "dc" | "gear" | "vib" | "coreless" | "servo" | "servo360" | "stepper" | "bldc" | "drive" | "fan" | "pump" | "sol" | "linear";
type T3 = [string, string, string];

export const MOTOR_GROUPS: { id: MotorGroup; name: T3 }[] = [
  { id: "dc", name: ["DC motors", "Moteurs DC", "Mota za DC"] },
  { id: "gear", name: ["Gear motors", "Motoréducteurs", "Mota zenye gia"] },
  { id: "servo", name: ["Servos", "Servomoteurs", "Servo"] },
  { id: "servo360", name: ["360° servos (continuous)", "Servos 360° (rotation continue)", "Servo za 360° (zinazozunguka)"] },
  { id: "vib", name: ["Vibration motors", "Moteurs vibreurs", "Mota za mtetemo"] },
  { id: "coreless", name: ["Coreless motors (tiny drones)", "Moteurs sans fer (mini drones)", "Mota bila kiini (droni ndogo)"] },
  { id: "stepper", name: ["Stepper motors", "Moteurs pas à pas", "Mota za hatua"] },
  { id: "bldc", name: ["Brushless and drones", "Brushless et drones", "Brushless na droni"] },
  { id: "drive", name: ["Drivers and relays", "Drivers et relais", "Viendeshaji na releji"] },
  { id: "fan", name: ["Cooling fans", "Ventilateurs", "Feni za kupoza"] },
  { id: "pump", name: ["Water pumps", "Pompes à eau", "Pampu za maji"] },
  { id: "sol", name: ["Solenoids and valves", "Solénoïdes et électrovannes", "Solenoidi na vali"] },
  { id: "linear", name: ["Linear actuators", "Vérins électriques", "Viendeshaji vya mstari"] },
];

/** A DC-type motor: two leads, spins with the volts across it. */
export interface DcDef {
  kind: string;
  pn: string;
  group: "dc" | "gear" | "vib" | "coreless" | "fan" | "pump" | "sol" | "linear";
  /** Rated volts. */
  v: number;
  /** No-load speed at the rated volts (output shaft for gear motors), rpm. */
  rpm: number;
  /** No-load and stall current at the rated volts, A. */
  i0: number;
  stall: number;
  /** Can diameter and length, mm. */
  dia: number;
  len: number;
  /** Gearbox: ratio, and its shape. */
  ratio?: number;
  box?: "n20" | "ga25" | "gb37" | "worm" | "ga12";
  /** Vibration motors: coin (flat) or a small can with a weight. */
  vib?: "coin" | "can";
  price: number;
}

/** A hobby servo. */
export interface ServoDef {
  kind: string;
  pn: string;
  group: "servo" | "servo360";
  /** Torque at 6 V, kg·cm. */
  kg: number;
  /** Seconds per 60° at 6 V (360° servos: rpm at full speed instead). */
  speed: number;
  /** Stall current, A. */
  stall: number;
  /** Size: micro (9 g), mini, standard, large. */
  size: "micro" | "mini" | "std" | "large";
  metal: boolean;
  color: string;
  vmax: number;
  grams: number;
  price: number;
}

// Running current with a light load: no-load plus a little of the stall.
export const runAmps = (d: DcDef) => d.i0 + 0.12 * (d.stall - d.i0);
/** The resistance the solver uses for the motor while it turns. */
export const runOhms = (d: DcDef) => d.v / runAmps(d);

const dc = (kind: string, pn: string, v: number, rpm: number, i0: number, stall: number, dia: number, len: number, price: number): DcDef => ({ kind, pn, group: "dc", v, rpm, i0, stall, dia, len, price });

export const DC_MOTORS: DcDef[] = [
  // Brushed "can" motors, by size code (diameter/length).
  dc("dc_130_3v", "130 (3 V)", 3, 8000, 0.15, 1.8, 20, 25, 0.6),
  dc("dc_130_6v", "130 (6 V)", 6, 11500, 0.12, 1.5, 20, 25, 0.7),
  dc("dc_140", "140", 6, 9800, 0.1, 1.4, 20, 27, 0.8),
  dc("dc_180", "180", 6, 9600, 0.15, 2.2, 20, 32, 1),
  dc("dc_260", "260", 6, 8800, 0.12, 2, 24, 30, 1.2),
  dc("dc_280", "280", 6, 9300, 0.16, 3, 24, 30, 1.3),
  dc("dc_300", "300", 6, 6800, 0.1, 1.2, 24, 26, 1.2),
  dc("dc_365", "365", 12, 11000, 0.15, 3.5, 28, 37, 2.5),
  dc("dc_370", "370 (6 V)", 6, 10000, 0.2, 4, 24.4, 31, 2),
  dc("dc_370_12v", "370 (12 V)", 12, 10000, 0.1, 2, 24.4, 31, 2),
  dc("dc_380", "380", 7.2, 15600, 0.6, 11, 28, 38, 3),
  dc("dc_385", "385 (12 V)", 12, 12000, 0.15, 4, 28, 38, 2.5),
  dc("dc_390", "390", 12, 6000, 0.2, 3.5, 28, 38, 3),
  dc("dc_395", "395", 12, 7000, 0.2, 4.5, 28, 46, 3.5),
  dc("dc_540", "540", 7.2, 16000, 1.5, 40, 36, 50, 5),
  dc("dc_545", "545", 12, 6000, 0.6, 15, 36, 50, 6),
  dc("dc_550", "550", 12, 18000, 1, 50, 36, 57, 6),
  dc("dc_555", "555", 12, 5000, 0.4, 12, 36, 57, 6),
  dc("dc_775", "775", 12, 10000, 0.8, 40, 42, 66, 9),
  dc("dc_795", "795", 12, 10000, 1, 60, 45, 66, 12),
  dc("dc_895", "895", 12, 3000, 0.5, 25, 45, 66, 14),
  dc("dc_scooter", "MY1016 (250 W)", 24, 2750, 1.5, 60, 85, 120, 35),
  dc("dc_wiper", "Wiper motor", 12, 45, 2, 18, 60, 110, 20),
];

const gm = (kind: string, pn: string, box: DcDef["box"], v: number, rpm: number, ratio: number, price: number): DcDef => {
  const sz = { n20: [12, 15, 0.04, 0.6], ga12: [12, 15, 0.05, 0.7], ga25: [24.4, 31, 0.12, 1.6], gb37: [36, 33, 0.15, 3.5], worm: [24.4, 31, 0.1, 1.4] }[box!];
  const amp = v >= 12 ? 1 : v <= 3 ? 1.4 : 1.2;
  return { kind, pn, group: "gear", v, rpm, i0: sz[2] * amp, stall: sz[3] * amp, dia: sz[0], len: sz[1], ratio, box, price };
};

export const GEAR_MOTORS: DcDef[] = [
  ...[[15, 1000], [30, 500], [50, 300], [100, 150], [150, 100], [200, 75], [300, 50], [500, 30], [1000, 15]].map(([rpm, r]) =>
    gm(`gm_n20_6v_${rpm}`, `N20 6 V ${rpm} rpm`, "n20", 6, rpm, r, rpm >= 500 ? 3.5 : 2.8)),
  ...[[60, 500], [100, 300], [200, 150], [300, 100], [500, 50]].map(([rpm, r]) => gm(`gm_n20_12v_${rpm}`, `N20 12 V ${rpm} rpm`, "n20", 12, rpm, r, 3.2)),
  ...[[60, 100], [100, 50], [200, 30]].map(([rpm, r]) => gm(`gm_n20_3v_${rpm}`, `N20 3 V ${rpm} rpm`, "n20", 3, rpm, r, 2.8)),
  ...[[30, 300], [100, 100], [300, 30]].map(([rpm, r]) => gm(`gm_ga12_${rpm}`, `GA12-N20 6 V ${rpm} rpm`, "ga12", 6, rpm, r, 4)),
  ...[[12, 488], [35, 171], [77, 78], [130, 46], [170, 35], [280, 21], [400, 15], [620, 9.6], [1000, 4.4]].map(([rpm, r]) =>
    gm(`gm_ga25_12v_${rpm}`, `JGA25-370 12 V ${rpm} rpm`, "ga25", 12, rpm, r, 7)),
  ...[[16, 488], [60, 131], [130, 46], [200, 30], [300, 21]].map(([rpm, r]) => gm(`gm_ga25_6v_${rpm}`, `JGA25-370 6 V ${rpm} rpm`, "ga25", 6, rpm, r, 6.5)),
  ...[[7, 1000], [12, 600], [33, 200], [66, 90], [107, 56], [160, 30], [210, 19], [320, 10], [530, 6.3], [960, 3.5]].map(([rpm, r]) =>
    gm(`gm_gb37_12v_${rpm}`, `JGB37-520 12 V ${rpm} rpm`, "gb37", 12, rpm, r, 9)),
  ...[[10, 600], [55, 90], [110, 56], [210, 19]].map(([rpm, r]) => gm(`gm_gb37_24v_${rpm}`, `JGB37-520 24 V ${rpm} rpm`, "gb37", 24, rpm, r, 10)),
  ...[[6, 1000], [16, 400], [40, 150], [100, 60]].map(([rpm, r]) => gm(`gm_worm_${rpm}`, `JGY-370 worm 12 V ${rpm} rpm`, "worm", 12, rpm, r, 9)),
];

const vb = (kind: string, pn: string, vib: "coin" | "can", v: number, rpm: number, i0: number, dia: number, len: number, price: number): DcDef => ({ kind, pn, group: "vib", v, rpm, i0, stall: i0 * 1.6, dia, len, vib, price });

export const VIB_MOTORS: DcDef[] = [
  vb("vib_0834", "Coin 0834", "coin", 3, 12000, 0.06, 8, 3.4, 0.4),
  vb("vib_1027", "Coin 1027", "coin", 3, 12000, 0.075, 10, 2.7, 0.4),
  vb("vib_1030", "Coin 1030", "coin", 3, 12000, 0.08, 10, 3, 0.4),
  vb("vib_1034", "Coin 1034", "coin", 3, 12000, 0.08, 10, 3.4, 0.4),
  vb("vib_1203", "Coin 1203", "coin", 3, 11000, 0.09, 12, 3, 0.5),
  vb("vib_0408", "Pager 0408", "can", 3, 13000, 0.07, 4, 8, 0.6),
  vb("vib_0612", "Pager 0612", "can", 3, 12000, 0.08, 6, 12, 0.6),
  vb("vib_0716", "Pager 0716", "can", 3, 12000, 0.09, 7, 16, 0.7),
  vb("vib_1020", "Pager 1020", "can", 3, 11000, 0.1, 10, 20, 0.8),
  vb("vib_130", "130 with weight (massage)", "can", 6, 9000, 0.25, 20, 25, 1.2),
];

const cl = (kind: string, pn: string, v: number, rpm: number, i0: number, stall: number, dia: number, len: number, price: number): DcDef => ({ kind, pn, group: "coreless", v, rpm, i0, stall, dia, len, price });

export const CORELESS: DcDef[] = [
  cl("cl_0612", "Coreless 0612", 3.7, 45000, 0.07, 0.9, 6, 12, 1.2),
  cl("cl_0615", "Coreless 0615", 3.7, 47000, 0.08, 1, 6, 15, 1.3),
  cl("cl_0716", "Coreless 0716", 3.7, 46000, 0.08, 1.5, 7, 16, 1.5),
  cl("cl_0720", "Coreless 0720", 3.7, 50000, 0.1, 2, 7, 20, 1.6),
  cl("cl_0820", "Coreless 0820", 3.7, 48000, 0.12, 2.5, 8, 20, 1.8),
  cl("cl_8520", "Coreless 8520", 3.7, 48000, 0.15, 3.5, 8.5, 20, 2),
  cl("cl_1020", "Coreless 1020", 3.7, 40000, 0.15, 4, 10, 20, 2.5),
  cl("cl_1215", "Coreless 1215", 6, 22000, 0.05, 0.8, 12, 15, 4),
  cl("cl_1625", "Coreless 1625", 12, 16000, 0.04, 1.1, 16, 25, 8),
];

const sv = (kind: string, pn: string, size: ServoDef["size"], kg: number, speed: number, stall: number, metal: boolean, color: string, vmax: number, grams: number, price: number, group: ServoDef["group"] = "servo"): ServoDef => ({ kind, pn, group, kg, speed, stall, size, metal, color, vmax, grams, price });

export const SERVOS: ServoDef[] = [
  sv("sv_sg92r", "SG92R", "micro", 2.5, 0.1, 0.75, false, "#2D63C8", 6, 9, 3),
  sv("sv_mg90s", "MG90S", "micro", 2.2, 0.08, 0.75, true, "#3A3D42", 6, 13.4, 3.5),
  sv("sv_mg90d", "MG90D", "micro", 2.4, 0.08, 0.75, true, "#3A3D42", 6, 13.4, 4),
  sv("sv_mg92b", "MG92B", "micro", 3.5, 0.11, 0.8, true, "#2B2F35", 6, 13.8, 6),
  sv("sv_es08ma", "ES08MA II", "micro", 2, 0.1, 0.7, true, "#2B2F35", 6, 12, 7),
  sv("sv_hxt900", "HXT900", "micro", 1.6, 0.12, 0.6, false, "#3A3D42", 6, 9, 3),
  sv("sv_ds04nfc", "DS04-NFC", "mini", 5.5, 0.15, 1, false, "#2B2F35", 6, 38, 6, "servo360"),
  sv("sv_fs90r", "FS90R", "micro", 1.5, 130, 0.7, false, "#2B2F35", 6, 9, 5, "servo360"),
  sv("sv_fs5103r", "FS5103R", "std", 3, 70, 1.2, false, "#2B2F35", 6, 40, 9, "servo360"),
  sv("sv_s4303r", "SM-S4303R", "std", 5, 55, 1.4, false, "#2B2F35", 6, 41, 12, "servo360"),
  sv("sv_mg996r360", "MG996R 360°", "std", 11, 60, 2.5, true, "#1B1C1F", 7.2, 55, 6, "servo360"),
  sv("sv_ldx218", "LDX-218", "std", 17, 0.16, 2, true, "#1B1C1F", 7.4, 60, 15),
  sv("sv_s3003", "S3003", "std", 4.1, 0.19, 1.2, false, "#1B1C1F", 6, 37, 10),
  sv("sv_sg5010", "SG5010", "std", 6.5, 0.16, 1.2, false, "#1B1C1F", 6, 38, 6),
  sv("sv_hs311", "HS-311", "std", 3.7, 0.15, 1.2, false, "#1B1C1F", 6, 43, 11),
  sv("sv_hs422", "HS-422", "std", 4.1, 0.16, 1.2, false, "#1B1C1F", 6, 45, 12),
  sv("sv_hs485hb", "HS-485HB", "std", 6, 0.18, 1.3, false, "#1B1C1F", 6, 45, 18),
  sv("sv_mg995", "MG995", "std", 10, 0.2, 2.5, true, "#1B1C1F", 7.2, 55, 6),
  sv("sv_mg996r", "MG996R", "std", 11, 0.17, 2.5, true, "#1B1C1F", 7.2, 55, 6),
  sv("sv_mg946r", "MG946R", "std", 13, 0.17, 2.5, true, "#1B1C1F", 7.2, 55, 8),
  sv("sv_mg958", "MG958", "std", 20, 0.15, 3, true, "#1B1C1F", 7.2, 65, 14),
  sv("sv_ds3218", "DS3218", "std", 21, 0.14, 2.6, true, "#1B1C1F", 6.8, 60, 13),
  sv("sv_ds3225", "DS3225", "std", 25, 0.13, 3, true, "#1B1C1F", 6.8, 60, 18),
  sv("sv_ds3235", "DS3235", "std", 35, 0.13, 3.5, true, "#1B1C1F", 7.4, 66, 25),
  sv("sv_rds3115", "RDS3115MG", "std", 15, 0.16, 2.2, true, "#1B1C1F", 7.2, 60, 12),
  sv("sv_ld20mg", "LD-20MG", "std", 20, 0.16, 2.7, true, "#1B1C1F", 7.4, 65, 14),
  sv("sv_ld27mg", "LD-27MG", "std", 27, 0.13, 3, true, "#1B1C1F", 7.4, 65, 18),
  sv("sv_ds5160", "DS5160", "large", 60, 0.15, 6, true, "#1B1C1F", 8.4, 155, 35),
  sv("sv_hs805bb", "HS-805BB", "large", 24.7, 0.14, 3.5, false, "#1B1C1F", 6, 152, 40),
];

const ld = (group: "fan" | "pump" | "sol" | "linear", kind: string, pn: string, v: number, rpm: number, amps: number, dia: number, len: number, price: number): DcDef => ({ kind, pn, group, v, rpm, i0: amps * 0.9, stall: amps * 1.8, dia, len, price });
export const LOADS: DcDef[] = [
  ...([[5, 30, 0.1], [5, 40, 0.12], [12, 40, 0.08], [5, 50, 0.15], [12, 60, 0.1], [12, 80, 0.15], [12, 92, 0.18], [12, 120, 0.25], [24, 120, 0.15], [12, 140, 0.3]] as const).map(([v, mm, a]) => ld("fan", `fan_${mm}_${v}v`, `Fan ${mm} mm ${v} V`, v, mm < 60 ? 6000 : 2500, a, mm, 10, mm / 20 + 1)),
  ld("fan", "fan_blower_5015", "Blower fan 5015 (12 V)", 12, 5000, 0.15, 50, 15, 3),
  ld("fan", "fan_blower_9733", "Blower fan 9733 (12 V)", 12, 3500, 0.4, 97, 33, 6),
  ld("pump", "pump_sub_3v", "Submersible pump 3–5 V", 4.5, 3000, 0.2, 24, 38, 2),
  ld("pump", "pump_sub_12v", "Submersible pump 12 V (DC30A)", 12, 3000, 0.35, 35, 50, 8),
  ld("pump", "pump_385", "Diaphragm pump 385 (12 V)", 12, 2500, 0.5, 28, 90, 6),
  ld("pump", "pump_370_air", "Air pump 370 (6 V, aquarium)", 6, 3000, 0.25, 24, 60, 3),
  ld("pump", "pump_peristaltic", "Peristaltic pump 12 V", 12, 80, 0.2, 32, 70, 9),
  ld("pump", "pump_brushless_12v", "Brushless water pump 12 V", 12, 4000, 0.6, 50, 70, 14),
  ld("sol", "sol_jf0530", "Push-pull solenoid JF-0530B (6 V)", 6, 0, 1.1, 15, 30, 3),
  ld("sol", "sol_jf0530_12", "Push-pull solenoid JF-0530B (12 V)", 12, 0, 0.55, 15, 30, 3),
  ld("sol", "sol_lock", "Solenoid door lock 12 V", 12, 0, 0.6, 30, 55, 6),
  ld("sol", "sol_valve_12", "Water solenoid valve 1/2\" 12 V", 12, 0, 0.4, 40, 60, 6),
  ld("sol", "sol_valve_mini", "Mini air valve 6 V", 6, 0, 0.2, 15, 30, 3),
  ld("sol", "sol_tubular", "Tubular solenoid 24 V", 24, 0, 0.5, 20, 40, 7),
  ...([[50, 12], [100, 12], [150, 12], [200, 12], [300, 12], [100, 24]] as const).map(([mm, v]) => ld("linear", `linear_${mm}_${v}v`, `Linear actuator ${mm} mm ${v} V`, v, 10, 1.2, 30, 100 + mm, 25 + mm / 10)),
];

export const ALL_DC = [...DC_MOTORS, ...GEAR_MOTORS, ...VIB_MOTORS, ...CORELESS, ...LOADS];
const DC_BY = new Map(ALL_DC.map((d) => [d.kind, d]));
const SV_BY = new Map(SERVOS.map((d) => [d.kind, d]));
export const dcDef = (kind: string | undefined) => (kind ? DC_BY.get(kind) : undefined);
export const servoDef = (kind: string | undefined) => (kind ? SV_BY.get(kind) : undefined);

/** Footprint (x, z) of a DC motor on the mat. */
export function dcSize(d: DcDef): [number, number] {
  if (d.vib === "coin") return [16, 34];
  const gearLen = d.box === "n20" || d.box === "ga12" ? 10 : d.box === "ga25" ? 22 : d.box === "gb37" ? 26 : d.box === "worm" ? 30 : 0;
  return [Math.max(22, d.dia + 4), Math.max(34, d.len + gearLen + 18)];
}

/** Servos scale from the SG90: 23 mm long → 40 mm (standard) → 66 mm (large). */
export const SERVO_SCALE = { micro: 1, mini: 1.4, std: 1.75, large: 2.9 } as const;

const rpmText = (d: DcDef) => `${d.rpm >= 1000 ? `${Math.round(d.rpm / 100) / 10}k` : d.rpm} rpm`;

/** Shelf names and "about" texts in English, French and Swahili. */
export function motorTexts(lang: 0 | 1 | 2): Record<string, string> {
  const out: Record<string, string> = {};
  const W = {
    dc: ["Brushed DC motor", "Moteur DC à balais", "Mota ya DC yenye brashi"],
    gear: ["Gear motor: slow and strong", "Motoréducteur : lent et fort", "Mota yenye gia: polepole na nguvu"],
    vib: ["Vibration motor (it buzzes, it does not turn anything)", "Moteur vibreur (il vibre, il ne fait rien tourner)", "Mota ya mtetemo (inatetemeka, haizungushi kitu)"],
    coreless: ["Coreless motor: very fast and light, for tiny drones", "Moteur sans fer : très rapide et léger, pour mini drones", "Mota bila kiini: kasi sana na nyepesi, kwa droni ndogo"],
    fan: ["Cooling fan (2 wires: + and −). Drive it through a transistor or MOSFET", "Ventilateur (2 fils : + et −). Pilote-le avec un transistor ou un MOSFET", "Feni ya kupoza (waya 2: + na −). Iendeshe kupitia transista au MOSFET"],
    pump: ["Water or air pump: a DC motor in a pump. Never on an Arduino pin: use a MOSFET or relay", "Pompe à eau ou à air : un moteur DC dans une pompe. Jamais sur une broche Arduino : utilise un MOSFET ou un relais", "Pampu ya maji au hewa: mota ya DC ndani ya pampu. Kamwe kwenye pini ya Arduino: tumia MOSFET au releji"],
    sol: ["Solenoid: a coil that pulls a metal rod (or opens a valve) when powered. Add a diode across it", "Solénoïde : une bobine qui tire une tige (ou ouvre une vanne) quand on l'alimente. Mets une diode en parallèle", "Solenoidi: koili inayovuta fimbo ya chuma (au kufungua vali) ikipata umeme. Weka diodi sambamba nayo"],
    linear: ["Linear actuator: a motor that pushes a rod out and pulls it back (swap + and − to reverse)", "Vérin électrique : un moteur qui pousse une tige et la rentre (inverse + et − pour changer de sens)", "Kiendeshaji cha mstari: mota inayosukuma fimbo nje na kuirudisha (badilisha + na − kugeuza)"],
    servo: ["Servo: turns to an angle from 0 to 180°", "Servo : tourne vers un angle de 0 à 180°", "Servo: inageuka kwa pembe 0 hadi 180°"],
    servo360: ["360° servo: the signal sets speed and direction, not an angle", "Servo 360° : le signal règle la vitesse et le sens, pas un angle", "Servo 360°: ishara inaweka kasi na mwelekeo, si pembe"],
    stall: ["stall", "bloqué", "ikikwama"],
    gears: ["metal gears", "engrenages métal", "gia za chuma"],
    plastic: ["plastic gears", "engrenages plastique", "gia za plastiki"],
    power: ["Too strong for the Arduino's 5 V pin: give it its own supply.", "Trop fort pour le 5 V de l'Arduino : donne-lui sa propre alimentation.", "Ina nguvu mno kwa pini ya 5 V ya Arduino: ipe chanzo chake cha umeme."],
  };
  for (const d of ALL_DC) {
    out[`lab.part.${d.kind}`] = d.pn;
    const gear = d.ratio ? ` · 1:${d.ratio}` : "";
    out[`lab.about.${d.kind}`] = d.group === "sol" || d.group === "fan" || d.group === "pump" || d.group === "linear" ? `${W[d.group][lang]} · ${d.v} V · ${Math.round(runAmps(d) * 1000)} mA` : `${W[d.group][lang]} · ${d.v} V · ${rpmText(d)}${gear} · ${Math.round(runAmps(d) * 1000)} mA (${W.stall[lang]} ${d.stall} A) · Ø${d.dia} mm`;
  }
  for (const s of SERVOS) {
    out[`lab.part.${s.kind}`] = s.pn;
    const spd = s.group === "servo360" ? `${s.speed} rpm` : `${s.speed} s/60°`;
    out[`lab.about.${s.kind}`] = `${W[s.group][lang]} · ${s.kg} kg·cm · ${spd} · ${s.grams} g · ${W[s.metal ? "gears" : "plastic"][lang]} · ${s.stall} A ${W.stall[lang]}${s.stall > 1 ? ` · ${W.power[lang]}` : ""}`;
  }
  return out;
}
