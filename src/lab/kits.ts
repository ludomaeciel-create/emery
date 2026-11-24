// Robot kits on the shelf: the robot car, FTC (REV, goBILDA), FRC, VEX V5,
// VEX IQ and LEGO SPIKE. Each part is described once here: which kit it comes
// from, its shape (kitmodels.ts draws it from these numbers, in mm), what it
// costs, and its name in three languages.
//
// These are 3D models for planning a robot: they sit on the bench, turn, and
// go on the shopping list, but nothing flows through them. Competition kits run
// on their own controllers (REV Control Hub, roboRIO, VEX Brain, SPIKE Hub),
// not on an Arduino, so the lab cannot run their code. The robot car parts that
// do work with an Arduino (TT motor, L298N, sonar, servo, line sensor…) are the
// simulated parts already on the shelf; they carry kit: "car" in catalog.ts.

export type Kit = "car" | "ftc" | "frc" | "v5" | "iq" | "spike";
export const KITS: { id: Kit; name: string }[] = [
  { id: "car", name: "Robot car" },
  { id: "ftc", name: "FTC (REV, goBILDA)" },
  { id: "frc", name: "FRC" },
  { id: "v5", name: "VEX V5" },
  { id: "iq", name: "VEX IQ" },
  { id: "spike", name: "LEGO SPIKE" },
];

type T3 = [en: string, fr: string, sw: string];

/** What a part does: one sentence for each, in three languages. */
export type Role =
  | "brain" | "hub" | "motor" | "servo" | "ctl" | "battery" | "power" | "structure" | "plate" | "bracket" | "hardware"
  | "wheel" | "omni" | "mecanum" | "track" | "caster" | "gear" | "sensor" | "camera" | "odometry" | "radio" | "gamepad"
  | "slide" | "swerve" | "shield" | "axle";

export const ROLE_TEXT: Record<Role, T3> = {
  brain: ["The robot's brain: it runs the program and talks to the motors and sensors.", "Le cerveau du robot : il exécute le programme et parle aux moteurs et capteurs.", "Ubongo wa roboti: unaendesha programu na kuongea na mota na vihisi."],
  hub: ["A hub that adds more motor and sensor ports, or shares power and data around the robot.", "Un boîtier qui ajoute des ports pour moteurs et capteurs, ou partage le courant et les données.", "Kitovu kinachoongeza milango ya mota na vihisi, au kugawa umeme na data."],
  motor: ["A motor with a gearbox: it turns a wheel, an arm or a lift.", "Un moteur avec réducteur : il fait tourner une roue, un bras ou un ascenseur.", "Mota yenye gia: inazungusha gurudumu, mkono au kiinua."],
  servo: ["A servo: it turns to an exact angle (or spins, in continuous mode).", "Un servo : il tourne jusqu'à un angle précis (ou en continu).", "Servo: inageuka hadi pembe kamili (au inazunguka mfululizo)."],
  ctl: ["A motor controller: it takes the brain's signal and gives the motor its power.", "Un contrôleur de moteur : il reçoit le signal du cerveau et alimente le moteur.", "Kidhibiti mota: kinapokea ishara ya ubongo na kuipa mota nguvu."],
  battery: ["The robot's battery: charge it fully before every match or lesson.", "La batterie du robot : charge-la à fond avant chaque match ou leçon.", "Betri ya roboti: ichaji kikamilifu kabla ya kila mechi au somo."],
  power: ["Power safety: it switches, protects or shares the battery's power.", "Sécurité électrique : il coupe, protège ou partage le courant de la batterie.", "Usalama wa umeme: inawasha, inalinda au kugawa umeme wa betri."],
  structure: ["A structure part: bolt parts to its holes to build the frame.", "Une pièce de structure : on visse les autres pièces dans ses trous pour faire le châssis.", "Kipande cha muundo: funga vipande vingine kwenye matundu yake kujenga fremu."],
  plate: ["A flat plate: the floor of the robot, where the boards and battery go.", "Une plaque plate : le plancher du robot, où vont les cartes et la batterie.", "Bamba tambarare: sakafu ya roboti, panapowekwa bodi na betri."],
  bracket: ["A bracket: it joins two parts at an angle, or holds a motor in place.", "Une équerre : elle relie deux pièces en angle, ou tient un moteur en place.", "Kishikio: kinaunganisha vipande viwili kwa pembe, au kushika mota."],
  hardware: ["Screws, nuts, spacers and pins: small, but every robot needs a bag of them.", "Vis, écrous, entretoises et goupilles : petits, mais chaque robot en a besoin.", "Skrubu, nati, nguzo na pini: vidogo, lakini kila roboti inavihitaji."],
  wheel: ["A wheel with grip: it pushes the robot forward and back.", "Une roue qui accroche : elle pousse le robot en avant et en arrière.", "Gurudumu lenye mshiko: linasukuma roboti mbele na nyuma."],
  omni: ["An omni wheel: small rollers let it slide sideways, so the robot turns easily.", "Une roue omni : de petits rouleaux la laissent glisser de côté, le robot tourne facilement.", "Gurudumu la omni: roli ndogo zinaliacha liteleze pembeni, roboti inageuka kwa urahisi."],
  mecanum: ["A mecanum wheel: rollers at 45° let the robot drive sideways (four needed).", "Une roue mecanum : des rouleaux à 45° permettent d'aller de côté (il en faut quatre).", "Gurudumu la mecanum: roli za 45° zinaruhusu roboti kwenda pembeni (yanahitajika manne)."],
  track: ["Tank tracks: they grip on rough ground and climb small steps.", "Des chenilles : elles accrochent sur sol difficile et montent de petites marches.", "Minyororo ya tanki: inashika ardhi mbaya na kupanda ngazi ndogo."],
  caster: ["A free wheel: it rolls in every direction and holds up the back of the robot.", "Une roue libre : elle roule dans tous les sens et soutient l'arrière du robot.", "Gurudumu huru: linazunguka kila upande na kushika nyuma ya roboti."],
  gear: ["A gear or sprocket: it passes turning from one shaft to another, faster or stronger.", "Un engrenage ou un pignon : il transmet la rotation d'un axe à l'autre, plus vite ou plus fort.", "Gia: inapitisha mzunguko kutoka mhimili mmoja hadi mwingine, kwa kasi au nguvu zaidi."],
  sensor: ["A sensor: it tells the brain what is around the robot.", "Un capteur : il dit au cerveau ce qu'il y a autour du robot.", "Kihisi: kinamwambia ubongo kilicho karibu na roboti."],
  camera: ["A camera: it sees targets, tags and game pieces so the robot can aim by itself.", "Une caméra : elle voit les cibles et les objets, le robot peut viser tout seul.", "Kamera: inaona shabaha na vitu, roboti inaweza kulenga yenyewe."],
  odometry: ["Odometry: it measures how far the robot moved, to know where it is on the field.", "Odométrie : elle mesure la distance parcourue, pour savoir où est le robot sur le terrain.", "Odometria: inapima umbali roboti ilioenda, kujua iko wapi uwanjani."],
  radio: ["The radio: it links the robot to the drivers' station.", "La radio : elle relie le robot au poste des pilotes.", "Redio: inaunganisha roboti na kituo cha madereva."],
  gamepad: ["The drivers' controller: two sticks and buttons to drive the robot.", "La manette des pilotes : deux joysticks et des boutons pour conduire.", "Kidhibiti cha madereva: vijiti viwili na vitufe kuendesha roboti."],
  slide: ["A linear slide: it lifts an arm or a claw high, straight up.", "Une glissière : elle monte un bras ou une pince tout droit, très haut.", "Reli ya kuteleza: inainua mkono au kibano juu moja kwa moja."],
  swerve: ["A swerve module: each wheel steers by itself, so the robot drives in any direction.", "Un module swerve : chaque roue tourne seule, le robot va dans toutes les directions.", "Moduli ya swerve: kila gurudumu linaelekezwa lenyewe, roboti inaenda upande wowote."],
  shield: ["A board for the Arduino: it makes wiring sensors and Bluetooth easier.", "Une carte pour l'Arduino : elle facilite le câblage des capteurs et du Bluetooth.", "Bodi ya Arduino: inarahisisha kuunganisha vihisi na Bluetooth."],
  axle: ["A shaft or axle: wheels and gears slide onto it and turn with it.", "Un axe : les roues et engrenages s'enfilent dessus et tournent avec lui.", "Mhimili: magurudumu na gia zinapachikwa juu yake na kuzunguka nao."],
};

/** How a part is drawn (kitmodels.ts). Sizes in mm. */
export type Shape =
  | { s: "plate"; w: number; d: number; t: number; color: string; pitch?: number; hole?: number; clear?: boolean; r?: number }
  | { s: "channel"; len: number; w: number; h: number; color: string; pitch: number; hole?: number }
  | { s: "extrusion"; len: number; size: number; color: string; h?: number }
  | { s: "tube"; len: number; w: number; h: number; color: string; pitch?: number }
  | { s: "beam"; holes: number; pitch: number; w: number; t: number; color: string; double?: boolean }
  | { s: "frame"; cols: number; rows: number; pitch: number; t: number; color: string }
  | { s: "bracket"; w: number; a: number; b: number; color: string; pitch: number }
  | { s: "wheel"; dia: number; width: number; tire: string; hub: string; kind: "rubber" | "omni" | "mecanum" | "traction" | "colson" }
  | { s: "track"; len: number; dia: number; width: number; color: string; wheel: string }
  | { s: "motor"; dia: number; len: number; color: string; gear?: { len: number; w: number; color: string; round?: boolean }; band?: string; shaft?: "hex" | "d" | "round" | "cross"; cap?: string }
  | { s: "tt"; color: string }
  | { s: "box"; w: number; d: number; h: number; color: string; top?: string; screen?: string; matrix?: boolean; ports?: number; accent?: string; button?: string; r?: number; label?: string }
  | { s: "servo"; w: number; d: number; h: number; color: string; horn?: string }
  | { s: "gear"; teeth: number; dia: number; t: number; color: string; bore?: "hex" | "round" | "cross" | "square"; sprocket?: boolean; spokes?: boolean }
  | { s: "standoff"; len: number; d: number; color: string; count?: number }
  | { s: "battery"; w: number; d: number; h: number; color: string; band?: string; cells?: number; label?: string }
  | { s: "sensor"; w: number; d: number; h: number; color: string; eye: "color" | "tof" | "eyes" | "button" | "dome" | "lens" | "magnet" | "two" | "force" | "row" }
  | { s: "axle"; len: number; dia: number; color: string; profile: "hex" | "cross" | "round" | "square" }
  | { s: "pins"; color: string; count: number }
  | { s: "caster"; kind: "ball" | "swivel"; dia: number }
  | { s: "rocker" }
  | { s: "gamepad"; color: string; accent?: string }
  | { s: "slide"; len: number; stages: number; color: string }
  | { s: "swerve"; color: string; wheel: number; motor: string }
  | { s: "breaker" }
  | { s: "disc"; dia: number; slots: number; color: string }
  | { s: "pantilt"; color: string }
  | { s: "holder"; color: string };

export interface KitPart {
  kind: string;
  kit: Kit;
  role: Role;
  shape: Shape;
  /** Typical price in US dollars (one item, or one pack). */
  price: number;
  /** What to type in a shop to find it. */
  search: string;
  name: T3;
  /** Numbers and model codes, the same in every language. */
  spec?: string;
  tags?: string;
}

const AL = "#BFC5CC", STEEL = "#9EA5AD", BLACK = "#1E2024";
const REV = "#F26B21", GOB = "#F2C300", VEX = "#D32F2F", IQBLUE = "#2E6FD8", TEAL = "#2BB3B1", SPK = "#F4D31C", LEGO_GREY = "#A7ADB4";
const same = (s: string): T3 => [s, s, s];

export const KIT_PARTS: KitPart[] = [
  // ─── Robot car (Arduino): the mechanical parts around the simulated ones ───
  { kind: "k_car2wd", kit: "car", role: "plate", price: 6, search: "2WD robot car chassis acrylic", name: ["2WD car chassis (bottom plate)", "Châssis voiture 2RM (plaque du bas)", "Chasisi ya gari 2WD (bamba la chini)"], spec: "≈ 210 × 135 mm, 3 mm acrylic", shape: { s: "plate", w: 210, d: 135, t: 3, color: "#E8B04A", pitch: 14, hole: 3.2, clear: true, r: 40 }, tags: "acrylic acrylique plexiglass frame" },
  { kind: "k_car2wdtop", kit: "car", role: "plate", price: 3, search: "2WD robot car chassis top plate", name: ["2WD car top plate", "Plaque du haut 2RM", "Bamba la juu 2WD"], spec: "≈ 160 × 125 mm", shape: { s: "plate", w: 160, d: 125, t: 3, color: "#E8B04A", pitch: 14, hole: 3.2, clear: true, r: 30 } },
  { kind: "k_car4wd", kit: "car", role: "plate", price: 14, search: "4WD robot car chassis kit", name: ["4WD car chassis plate", "Plaque de châssis 4RM", "Bamba la chasisi 4WD"], spec: "≈ 255 × 150 mm", shape: { s: "plate", w: 255, d: 150, t: 3, color: "#E8B04A", pitch: 14, hole: 3.2, clear: true, r: 12 }, tags: "4 wheel quatre roues" },
  { kind: "k_ttblock", kit: "car", role: "bracket", price: 1.5, search: "TT motor aluminium mount bracket", name: ["TT motor metal block", "Bloc métal pour moteur TT", "Kizuizi cha chuma cha mota TT"], spec: "2 × M3 for the motor, 2 × M3 for the plate", shape: { s: "box", w: 24, d: 12, h: 10, color: AL, r: 1 }, tags: "aluminium bracket mount support" },
  { kind: "k_ttmount", kit: "car", role: "bracket", price: 0.5, search: "TT motor acrylic T mount", name: ["TT motor acrylic T-mount", "Support en T acrylique moteur TT", "Kishikio cha T cha mota TT"], shape: { s: "bracket", w: 30, a: 28, b: 8, color: "#E8B04A", pitch: 0 } },
  { kind: "k_ttspare", kit: "car", role: "motor", price: 1.8, search: "TT gear motor 1:48 yellow", name: ["TT motor (spare, no wheel)", "Moteur TT (de rechange, sans roue)", "Mota TT (ya akiba, bila gurudumu)"], spec: "3–6 V, 1:48, ≈ 200 rpm", shape: { s: "tt", color: "#F2C300" } },
  { kind: "k_wheel65", kit: "car", role: "wheel", price: 1.2, search: "65mm robot car wheel TT", name: ["65 mm car wheel", "Roue de voiture 65 mm", "Gurudumu la gari mm 65"], spec: "Ø 65 × 26 mm", shape: { s: "wheel", dia: 65, width: 26, tire: "#1A1B1E", hub: "#F2C300", kind: "rubber" } },
  { kind: "k_mecanum60", kit: "car", role: "mecanum", price: 18, search: "60mm mecanum wheel set TT", name: ["60 mm mecanum wheels (set of 4)", "Roues mecanum 60 mm (lot de 4)", "Magurudumu ya mecanum mm 60 (seti ya 4)"], spec: "Ø 60 mm, fits TT motors", shape: { s: "wheel", dia: 60, width: 32, tire: "#2A2C30", hub: "#F2C300", kind: "mecanum" } },
  { kind: "k_tracks", kit: "car", role: "track", price: 22, search: "robot tank track chassis", name: ["Tank tracks (pair)", "Chenilles (paire)", "Minyororo ya tanki (jozi)"], shape: { s: "track", len: 180, dia: 44, width: 30, color: "#1A1B1E", wheel: "#B9BEC4" } },
  { kind: "k_swivel", kit: "car", role: "caster", price: 1, search: "1 inch swivel caster wheel", name: ["Swivel caster wheel", "Roulette pivotante", "Gurudumu linalozunguka"], spec: "1 inch, 4 screw holes", shape: { s: "caster", kind: "swivel", dia: 25 } },
  { kind: "k_ballcaster", kit: "car", role: "caster", price: 1.5, search: "ball caster robot", name: ["Ball caster", "Roulette à bille", "Gurudumu la mpira"], spec: "Ø 15 mm steel ball", shape: { s: "caster", kind: "ball", dia: 15 } },
  { kind: "k_standoffs", kit: "car", role: "hardware", price: 4, search: "M3 brass standoff kit", name: ["Brass standoffs M3 (kit)", "Entretoises laiton M3 (kit)", "Nguzo za shaba M3 (seti)"], spec: "10, 20, 40 mm", shape: { s: "standoff", len: 40, d: 5.5, color: "#C9A227", count: 4 } },
  { kind: "k_screws", kit: "car", role: "hardware", price: 3, search: "M3 screw nut assortment kit", name: ["M3 screws and nuts (bag)", "Vis et écrous M3 (sachet)", "Skrubu na nati M3 (mfuko)"], shape: { s: "pins", color: "#C9CED4", count: 8 } },
  { kind: "k_holder18650", kit: "car", role: "battery", price: 2, search: "2x 18650 battery holder", name: ["2 × 18650 holder (no cells)", "Support 2 × 18650 (sans piles)", "Kishikio 2 × 18650 (bila seli)"], spec: "7.4 V with 2 cells, 3.7 V each", shape: { s: "battery", w: 42, d: 78, h: 20, color: BLACK, cells: 2 } },
  { kind: "k_rocker", kit: "car", role: "power", price: 0.3, search: "KCD1 rocker switch", name: ["Rocker power switch", "Interrupteur à bascule", "Swichi ya kubonyeza"], spec: "KCD1, 2 pins", shape: { s: "rocker" } },
  { kind: "k_shield", kit: "car", role: "shield", price: 3, search: "Arduino sensor shield v5", name: ["Arduino Sensor Shield V5", "Shield capteurs Arduino V5", "Ngao ya vihisi Arduino V5"], spec: "G-V-S rows for every pin", shape: { s: "box", w: 68, d: 54, h: 12, color: "#1C4FA3", ports: 14, label: "SENSOR SHIELD V5" } },
  { kind: "k_hc05", kit: "car", role: "radio", price: 5, search: "HC-05 bluetooth module", name: ["HC-05 Bluetooth module", "Module Bluetooth HC-05", "Moduli ya Bluetooth HC-05"], spec: "drive the car from a phone", shape: { s: "box", w: 16, d: 38, h: 6, color: "#1C4FA3", label: "HC-05" } },
  { kind: "k_line3", kit: "car", role: "sensor", price: 3, search: "3 channel line tracking sensor", name: ["3-channel line tracker", "Suiveur de ligne 3 voies", "Kifuata mstari njia 3"], spec: "3 × TCRT5000", shape: { s: "sensor", w: 56, d: 20, h: 6, color: "#1C4FA3", eye: "row" } },
  { kind: "k_encoder", kit: "car", role: "odometry", price: 1.5, search: "TT motor encoder disc speed sensor", name: ["Speed encoder disc", "Disque codeur de vitesse", "Diski ya kupima kasi"], spec: "20 slots", shape: { s: "disc", dia: 25, slots: 20, color: BLACK } },
  { kind: "k_pantilt", kit: "car", role: "bracket", price: 3, search: "SG90 pan tilt bracket", name: ["SG90 pan-tilt bracket", "Support pan-tilt SG90", "Kishikio cha pan-tilt SG90"], shape: { s: "pantilt", color: BLACK } },
  { kind: "k_sonarholder", kit: "car", role: "bracket", price: 1, search: "HC-SR04 ultrasonic sensor holder bracket", name: ["Ultrasonic sensor holder", "Support de capteur à ultrasons", "Kishikio cha kihisi cha ultrasonic"], spec: "for HC-SR04", shape: { s: "holder", color: BLACK } },
  { kind: "k_n20", kit: "car", role: "motor", price: 4, search: "N20 micro gear motor", name: ["N20 micro gear motor", "Micro-moteur N20", "Mota ndogo N20"], spec: "6 V, 100–300 rpm", shape: { s: "motor", dia: 12, len: 24, color: "#C9CED4", gear: { len: 10, w: 12, color: "#C9A227" }, shaft: "d" } },

  // ─── FTC: REV Robotics ───
  { kind: "k_revch", kit: "ftc", role: "brain", price: 325, search: "REV Control Hub REV-31-1595", name: same("REV Control Hub"), spec: "REV-31-1595 · 4 motor, 6 servo, 8 digital, 4 analog, 4 I²C", shape: { s: "box", w: 143, d: 103, h: 29, color: BLACK, accent: REV, ports: 18, label: "CONTROL HUB" }, tags: "rev robotics android" },
  { kind: "k_reveh", kit: "ftc", role: "hub", price: 225, search: "REV Expansion Hub REV-31-1153", name: same("REV Expansion Hub"), spec: "REV-31-1153 · 4 more motors, 6 more servos", shape: { s: "box", w: 143, d: 103, h: 29, color: BLACK, accent: "#8A8F96", ports: 18, label: "EXPANSION HUB" } },
  { kind: "k_revdh", kit: "ftc", role: "gamepad", price: 285, search: "REV Driver Hub", name: same("REV Driver Hub"), spec: "the drivers' screen: gamepads plug into it", shape: { s: "box", w: 180, d: 110, h: 22, color: BLACK, screen: "#0E1A2B", accent: REV } },
  { kind: "k_revbat", kit: "ftc", role: "battery", price: 75, search: "REV Slim Battery 12V NiMH", name: ["REV Slim Battery", "Batterie REV Slim", "Betri ya REV Slim"], spec: "12 V 3000 mAh NiMH", shape: { s: "battery", w: 60, d: 140, h: 28, color: BLACK, band: REV, label: "12V NiMH" } },
  { kind: "k_revswitch", kit: "ftc", role: "power", price: 30, search: "REV Switch Cable and Bracket", name: ["REV power switch", "Interrupteur REV", "Swichi ya REV"], spec: "required by the rules", shape: { s: "box", w: 40, d: 28, h: 22, color: BLACK, button: "#D32F2F" } },
  { kind: "k_revhdhex", kit: "ftc", role: "motor", price: 37, search: "REV HD Hex Motor", name: same("REV HD Hex Motor"), spec: "12 V, 6000 rpm before the gearbox", shape: { s: "motor", dia: 37, len: 58, color: BLACK, gear: { len: 46, w: 37, color: "#4A4F57", round: true }, band: REV, shaft: "hex" } },
  { kind: "k_revcorehex", kit: "ftc", role: "motor", price: 25, search: "REV Core Hex Motor", name: same("REV Core Hex Motor"), spec: "125 rpm, 3.2 N·m", shape: { s: "box", w: 66, d: 47, h: 40, color: BLACK, accent: REV, r: 6, label: "CORE HEX" } },
  { kind: "k_revup", kit: "ftc", role: "motor", price: 60, search: "REV UltraPlanetary HD Hex", name: same("REV UltraPlanetary"), spec: "stack 3:1, 4:1, 5:1 cartridges", shape: { s: "motor", dia: 37, len: 58, color: BLACK, gear: { len: 52, w: 40, color: "#A8AEB6" }, band: REV, shaft: "hex" } },
  { kind: "k_revservo", kit: "ftc", role: "servo", price: 34, search: "REV Smart Robot Servo", name: same("REV Smart Robot Servo"), spec: "270° or continuous", shape: { s: "servo", w: 40, d: 20, h: 40, color: BLACK, horn: REV } },
  { kind: "k_rev15", kit: "ftc", role: "structure", price: 6, search: "REV 15mm extrusion 420mm", name: ["REV 15 mm extrusion", "Profilé REV 15 mm", "Kipande cha REV mm 15"], spec: "420 mm, M3 slots", shape: { s: "extrusion", len: 420, size: 15, color: BLACK } },
  { kind: "k_rev15bracket", kit: "ftc", role: "bracket", price: 5, search: "REV 15mm 90 degree bracket", name: ["REV 15 mm 90° bracket", "Équerre REV 15 mm 90°", "Kishikio cha REV mm 15 90°"], shape: { s: "bracket", w: 15, a: 30, b: 30, color: BLACK, pitch: 8 } },
  { kind: "k_revcolor", kit: "ftc", role: "sensor", price: 30, search: "REV Color Sensor V3", name: same("REV Color Sensor V3"), spec: "colour + distance up to ≈ 10 cm", shape: { s: "sensor", w: 22, d: 22, h: 8, color: BLACK, eye: "color" } },
  { kind: "k_rev2m", kit: "ftc", role: "sensor", price: 32, search: "REV 2m Distance Sensor", name: ["REV 2 m Distance Sensor", "Capteur de distance REV 2 m", "Kihisi cha umbali REV m 2"], spec: "time-of-flight laser, up to 2 m", shape: { s: "sensor", w: 22, d: 22, h: 8, color: BLACK, eye: "tof" } },
  { kind: "k_revtouch", kit: "ftc", role: "sensor", price: 12, search: "REV Touch Sensor", name: same("REV Touch Sensor"), shape: { s: "sensor", w: 22, d: 22, h: 10, color: BLACK, eye: "button" } },
  { kind: "k_revlimit", kit: "ftc", role: "sensor", price: 12, search: "REV Magnetic Limit Switch", name: ["REV magnetic limit switch", "Fin de course magnétique REV", "Swichi ya sumaku REV"], spec: "feels a magnet: stops a lift at the top", shape: { s: "sensor", w: 22, d: 22, h: 8, color: BLACK, eye: "magnet" } },
  { kind: "k_rev90", kit: "ftc", role: "wheel", price: 10, search: "REV 90mm Traction Wheel", name: ["REV 90 mm traction wheel", "Roue de traction REV 90 mm", "Gurudumu la REV mm 90"], shape: { s: "wheel", dia: 90, width: 20, tire: "#1A1B1E", hub: REV, kind: "traction" } },
  { kind: "k_rev75omni", kit: "ftc", role: "omni", price: 15, search: "REV 75mm Omni Wheel", name: ["REV 75 mm omni wheel", "Roue omni REV 75 mm", "Gurudumu la omni REV mm 75"], shape: { s: "wheel", dia: 75, width: 26, tire: "#1A1B1E", hub: REV, kind: "omni" } },
  { kind: "k_revimu", kit: "ftc", role: "sensor", price: 25, search: "REV 9-axis IMU", name: ["REV 9-axis IMU", "Centrale inertielle REV 9 axes", "IMU ya REV mihimili 9"], spec: "knows which way the robot faces", shape: { s: "sensor", w: 22, d: 22, h: 6, color: BLACK, eye: "two" } },
  // ─── FTC: goBILDA ───
  { kind: "k_gobmotor", kit: "ftc", role: "motor", price: 45, search: "goBILDA 5203 Yellow Jacket 312 rpm", name: ["goBILDA Yellow Jacket motor", "Moteur goBILDA Yellow Jacket", "Mota ya goBILDA Yellow Jacket"], spec: "5203 series, 312 rpm, 8 mm REX shaft", shape: { s: "motor", dia: 37, len: 58, color: BLACK, gear: { len: 40, w: 37, color: GOB, round: true }, shaft: "d", cap: GOB }, tags: "gobilda yellow jacket" },
  { kind: "k_gobuch", kit: "ftc", role: "structure", price: 16, search: "goBILDA 1120 U-Channel 288mm", name: ["goBILDA U-channel", "U-channel goBILDA", "U-channel ya goBILDA"], spec: "1120 series, 48 × 48 mm, 288 mm", shape: { s: "channel", len: 288, w: 48, h: 48, color: AL, pitch: 8, hole: 4 } },
  { kind: "k_goblowside", kit: "ftc", role: "structure", price: 12, search: "goBILDA 1121 Low-Side U-Channel", name: ["goBILDA low-side U-channel", "U-channel bas goBILDA", "U-channel fupi ya goBILDA"], spec: "1121 series, 48 × 24 mm", shape: { s: "channel", len: 240, w: 48, h: 24, color: AL, pitch: 8, hole: 4 } },
  { kind: "k_gobgrid", kit: "ftc", role: "plate", price: 15, search: "goBILDA Grid Plate", name: ["goBILDA grid plate", "Plaque grille goBILDA", "Bamba la gridi la goBILDA"], spec: "8 mm grid pattern", shape: { s: "plate", w: 192, d: 120, t: 2.5, color: AL, pitch: 8, hole: 4 } },
  { kind: "k_gobmec", kit: "ftc", role: "mecanum", price: 100, search: "goBILDA 104mm GripForce mecanum wheel set", name: ["goBILDA mecanum wheels (4)", "Roues mecanum goBILDA (4)", "Magurudumu ya mecanum goBILDA (4)"], spec: "Ø 104 mm, 2 left + 2 right", shape: { s: "wheel", dia: 104, width: 50, tire: "#2A2C30", hub: GOB, kind: "mecanum" } },
  { kind: "k_gobomni", kit: "ftc", role: "omni", price: 25, search: "goBILDA 96mm omni wheel", name: ["goBILDA 96 mm omni wheel", "Roue omni goBILDA 96 mm", "Gurudumu la omni goBILDA mm 96"], shape: { s: "wheel", dia: 96, width: 38, tire: "#2A2C30", hub: BLACK, kind: "omni" } },
  { kind: "k_gobservo", kit: "ftc", role: "servo", price: 30, search: "goBILDA 2000 Series Dual Mode Servo", name: ["goBILDA dual mode servo", "Servo goBILDA double mode", "Servo ya goBILDA njia mbili"], spec: "2000 series, 25-2 torque", shape: { s: "servo", w: 40, d: 20, h: 38, color: BLACK, horn: GOB } },
  { kind: "k_gobviper", kit: "ftc", role: "slide", price: 140, search: "goBILDA Viper-Slide kit", name: ["goBILDA Viper-Slide", "Glissière goBILDA Viper", "Reli ya goBILDA Viper"], spec: "4 stages, 336 mm, string-driven", shape: { s: "slide", len: 336, stages: 4, color: BLACK } },
  { kind: "k_gobbracket", kit: "ftc", role: "bracket", price: 6, search: "goBILDA pattern bracket", name: ["goBILDA pattern bracket", "Équerre goBILDA", "Kishikio cha goBILDA"], shape: { s: "bracket", w: 32, a: 40, b: 40, color: AL, pitch: 8 } },
  { kind: "k_gobshaft", kit: "ftc", role: "axle", price: 5, search: "goBILDA 8mm REX shaft", name: ["goBILDA 8 mm REX shaft", "Axe goBILDA REX 8 mm", "Mhimili wa goBILDA REX mm 8"], spec: "200 mm", shape: { s: "axle", len: 200, dia: 8, color: STEEL, profile: "round" } },
  { kind: "k_gobsprocket", kit: "ftc", role: "gear", price: 9, search: "goBILDA 3407 sprocket 24 tooth", name: ["goBILDA 24-tooth sprocket", "Pignon goBILDA 24 dents", "Sprocket ya goBILDA meno 24"], spec: "#25 chain", shape: { s: "gear", teeth: 24, dia: 50, t: 5, color: STEEL, sprocket: true, bore: "round" } },
  { kind: "k_gobpinpoint", kit: "ftc", role: "odometry", price: 50, search: "goBILDA Pinpoint Odometry Computer", name: ["goBILDA Pinpoint odometry computer", "Ordinateur d'odométrie goBILDA Pinpoint", "Kompyuta ya odometria goBILDA Pinpoint"], shape: { s: "box", w: 32, d: 32, h: 8, color: BLACK, accent: GOB } },
  { kind: "k_gobpod", kit: "ftc", role: "odometry", price: 55, search: "goBILDA Swingarm Odometry Pod", name: ["goBILDA odometry pod", "Pod d'odométrie goBILDA", "Pod ya odometria goBILDA"], spec: "a free wheel with an encoder", shape: { s: "wheel", dia: 35, width: 14, tire: "#2A2C30", hub: GOB, kind: "omni" } },
  { kind: "k_ftcpad", kit: "ftc", role: "gamepad", price: 30, search: "Logitech F310 gamepad", name: ["Gamepad (Logitech F310)", "Manette (Logitech F310)", "Kidhibiti (Logitech F310)"], shape: { s: "gamepad", color: "#2B2D31", accent: "#8A8F96" } },
  { kind: "k_ftccam", kit: "ftc", role: "camera", price: 25, search: "Logitech C270 webcam", name: ["Webcam (for AprilTags)", "Webcam (pour AprilTags)", "Kamera ya wavuti (kwa AprilTags)"], spec: "USB, 720p", shape: { s: "sensor", w: 70, d: 25, h: 30, color: "#2B2D31", eye: "lens" } },

  // ─── FRC ───
  { kind: "k_roborio", kit: "frc", role: "brain", price: 450, search: "NI roboRIO 2.0", name: same("NI roboRIO 2.0"), spec: "the FRC robot controller", shape: { s: "box", w: 146, d: 152, h: 36, color: "#ECEEF1", accent: "#1F5FAD", ports: 22, label: "roboRIO" } },
  { kind: "k_pdh", kit: "frc", role: "power", price: 260, search: "REV Power Distribution Hub", name: ["Power Distribution Hub", "Répartiteur d'alimentation (PDH)", "Kitovu cha kugawa umeme (PDH)"], spec: "24 fused channels", shape: { s: "box", w: 200, d: 110, h: 34, color: BLACK, accent: REV, ports: 24, label: "PDH" } },
  { kind: "k_frcradio", kit: "frc", role: "radio", price: 160, search: "Vivid-Hosting VH-109 FRC radio", name: ["Robot radio (VH-109)", "Radio du robot (VH-109)", "Redio ya roboti (VH-109)"], shape: { s: "box", w: 110, d: 80, h: 26, color: "#F4F5F7", accent: "#1F5FAD", label: "VH-109" } },
  { kind: "k_frcbat", kit: "frc", role: "battery", price: 60, search: "FRC 12V 18Ah SLA battery", name: ["12 V 18 Ah battery", "Batterie 12 V 18 Ah", "Betri V 12 Ah 18"], spec: "sealed lead-acid, ≈ 6 kg", shape: { s: "battery", w: 77, d: 181, h: 167, color: BLACK, band: "#E1E3E6", label: "12V 18Ah" } },
  { kind: "k_breaker", kit: "frc", role: "power", price: 40, search: "120A main breaker FRC", name: ["120 A main breaker", "Disjoncteur principal 120 A", "Kivunja-mzunguko 120 A"], spec: "the robot's big red off button", shape: { s: "breaker" } },
  { kind: "k_kraken", kit: "frc", role: "motor", price: 200, search: "WCP Kraken X60 motor", name: same("Kraken X60"), spec: "brushless, controller built in", shape: { s: "motor", dia: 60, len: 70, color: BLACK, band: "#6A3FA0", shaft: "round", cap: "#2C3036" } },
  { kind: "k_falcon", kit: "frc", role: "motor", price: 190, search: "Falcon 500 motor", name: same("Falcon 500"), spec: "brushless, Talon FX inside", shape: { s: "motor", dia: 60, len: 76, color: BLACK, band: "#E3E5E8", shaft: "round" } },
  { kind: "k_neo", kit: "frc", role: "motor", price: 45, search: "REV NEO brushless motor", name: ["REV NEO brushless motor", "Moteur sans balais REV NEO", "Mota isiyo na brashi REV NEO"], spec: "5676 rpm", shape: { s: "motor", dia: 60, len: 58, color: "#2C3036", band: AL, shaft: "round" } },
  { kind: "k_neo550", kit: "frc", role: "motor", price: 35, search: "REV NEO 550", name: same("REV NEO 550"), spec: "small and fast: intakes, shooters", shape: { s: "motor", dia: 35, len: 52, color: "#2C3036", band: AL, shaft: "round" } },
  { kind: "k_sparkmax", kit: "frc", role: "ctl", price: 90, search: "REV SPARK MAX motor controller", name: same("REV SPARK MAX"), spec: "for NEO motors, CAN or PWM", shape: { s: "box", w: 70, d: 35, h: 26, color: "#2C3036", accent: "#2E7DD7", label: "SPARK MAX" } },
  { kind: "k_talonsrx", kit: "frc", role: "ctl", price: 90, search: "CTRE Talon SRX", name: same("CTRE Talon SRX"), shape: { s: "box", w: 70, d: 38, h: 26, color: BLACK, accent: VEX, label: "TALON SRX" } },
  { kind: "k_maxswerve", kit: "frc", role: "swerve", price: 300, search: "REV MAXSwerve module", name: ["MAXSwerve module", "Module MAXSwerve", "Moduli ya MAXSwerve"], spec: "3 in wheel, NEO + NEO 550", shape: { s: "swerve", color: AL, wheel: 76, motor: "#2C3036" } },
  { kind: "k_mk4i", kit: "frc", role: "swerve", price: 320, search: "SDS MK4i swerve module", name: ["SDS MK4i swerve module", "Module swerve SDS MK4i", "Moduli ya swerve SDS MK4i"], spec: "4 in wheel", shape: { s: "swerve", color: "#2C3036", wheel: 101, motor: BLACK } },
  { kind: "k_tube2x1", kit: "frc", role: "structure", price: 25, search: "2x1 aluminum box tube 0.0625 wall", name: ["2 × 1 in aluminium tube", "Tube alu 2 × 1 pouce", "Bomba la aluminiamu inchi 2 × 1"], spec: "36 in, 1/16 in wall, 1/2 in hole pattern", shape: { s: "tube", len: 500, w: 51, h: 25.4, color: AL, pitch: 12.7 } },
  { kind: "k_tube1x1", kit: "frc", role: "structure", price: 18, search: "1x1 aluminum box tube", name: ["1 × 1 in aluminium tube", "Tube alu 1 × 1 pouce", "Bomba la aluminiamu inchi 1 × 1"], shape: { s: "tube", len: 500, w: 25.4, h: 25.4, color: AL, pitch: 12.7 } },
  { kind: "k_colson", kit: "frc", role: "wheel", price: 10, search: "4 inch Colson wheel", name: ["4 in Colson wheel", "Roue Colson 4 pouces", "Gurudumu la Colson inchi 4"], shape: { s: "wheel", dia: 101, width: 38, tire: "#2B2D31", hub: "#2B2D31", kind: "colson" } },
  { kind: "k_pigeon", kit: "frc", role: "sensor", price: 200, search: "CTRE Pigeon 2.0 IMU", name: ["Pigeon 2.0 IMU", "Centrale inertielle Pigeon 2.0", "IMU ya Pigeon 2.0"], spec: "knows the robot's heading", shape: { s: "sensor", w: 50, d: 40, h: 14, color: "#2C3036", eye: "two" } },
  { kind: "k_cancoder", kit: "frc", role: "sensor", price: 70, search: "CTRE CANcoder", name: same("CTRE CANcoder"), spec: "absolute angle of each swerve wheel", shape: { s: "sensor", w: 40, d: 40, h: 14, color: "#2C3036", eye: "magnet" } },
  { kind: "k_limelight", kit: "frc", role: "camera", price: 400, search: "Limelight 3 vision camera", name: same("Limelight 3"), spec: "finds AprilTags and targets", shape: { s: "box", w: 97, d: 32, h: 56, color: "#2C3036", accent: "#2EE57F", screen: "#0B0F14" } },
  { kind: "k_versaplanetary", kit: "frc", role: "gear", price: 75, search: "VEXpro VersaPlanetary gearbox", name: ["VersaPlanetary gearbox", "Réducteur VersaPlanetary", "Gia ya VersaPlanetary"], shape: { s: "motor", dia: 46, len: 60, color: AL, band: VEX, shaft: "hex" } },

  // ─── VEX V5 ───
  { kind: "k_v5brain", kit: "v5", role: "brain", price: 340, search: "VEX V5 Robot Brain", name: ["VEX V5 Brain", "Cerveau VEX V5", "Ubongo wa VEX V5"], spec: "21 smart ports, touch screen", shape: { s: "box", w: 129, d: 105, h: 33, color: BLACK, screen: "#14181F", accent: VEX, ports: 21 } },
  { kind: "k_v5bat", kit: "v5", role: "battery", price: 125, search: "VEX V5 Robot Battery", name: ["VEX V5 battery", "Batterie VEX V5", "Betri ya VEX V5"], spec: "Li-ion 1100 mAh", shape: { s: "battery", w: 58, d: 124, h: 40, color: BLACK, band: VEX, label: "V5" } },
  { kind: "k_v5ctl", kit: "v5", role: "gamepad", price: 125, search: "VEX V5 Controller", name: ["VEX V5 controller", "Manette VEX V5", "Kidhibiti cha VEX V5"], shape: { s: "gamepad", color: BLACK, accent: VEX } },
  { kind: "k_v5radio", kit: "v5", role: "radio", price: 40, search: "VEX V5 Robot Radio", name: ["VEX V5 radio", "Radio VEX V5", "Redio ya VEX V5"], shape: { s: "box", w: 50, d: 30, h: 22, color: BLACK, accent: VEX } },
  { kind: "k_v5motor", kit: "v5", role: "motor", price: 50, search: "VEX V5 Smart Motor 11W", name: ["VEX V5 Smart Motor (11 W)", "Moteur VEX V5 Smart (11 W)", "Mota ya VEX V5 Smart (W 11)"], spec: "swap cartridges: 100, 200 or 600 rpm", shape: { s: "box", w: 64, d: 48, h: 33, color: BLACK, accent: VEX, r: 4, label: "V5" } },
  { kind: "k_v5motor55", kit: "v5", role: "motor", price: 40, search: "VEX V5 Smart Motor 5.5W", name: ["VEX V5 Smart Motor (5.5 W)", "Moteur VEX V5 Smart (5,5 W)", "Mota ya VEX V5 Smart (W 5.5)"], shape: { s: "box", w: 52, d: 40, h: 30, color: BLACK, accent: VEX, r: 4 } },
  { kind: "k_v5cchan", kit: "v5", role: "structure", price: 15, search: "VEX C-Channel 1x2x1x25", name: ["VEX C-channel 1×2×1×25", "C-channel VEX 1×2×1×25", "C-channel ya VEX 1×2×1×25"], spec: "aluminium, ½ in hole pitch", shape: { s: "channel", len: 318, w: 25.4, h: 12.7, color: AL, pitch: 12.7, hole: 4.3 } },
  { kind: "k_v5angle", kit: "v5", role: "structure", price: 10, search: "VEX angle 2x2x25", name: ["VEX angle 2×2×25", "Cornière VEX 2×2×25", "Pembe ya VEX 2×2×25"], shape: { s: "bracket", w: 318, a: 25.4, b: 25.4, color: AL, pitch: 12.7 } },
  { kind: "k_v5plate", kit: "v5", role: "plate", price: 9, search: "VEX flat plate 5x25", name: ["VEX plate 5×25", "Plaque VEX 5×25", "Bamba la VEX 5×25"], shape: { s: "plate", w: 318, d: 64, t: 1.2, color: AL, pitch: 12.7, hole: 4.3 } },
  { kind: "k_v5omni4", kit: "v5", role: "omni", price: 30, search: "VEX 4 inch omni wheel", name: ["VEX 4 in omni wheel", "Roue omni VEX 4 pouces", "Gurudumu la omni VEX inchi 4"], shape: { s: "wheel", dia: 101, width: 30, tire: "#3A3D42", hub: "#5B6068", kind: "omni" } },
  { kind: "k_v5omni325", kit: "v5", role: "omni", price: 25, search: "VEX 3.25 inch omni wheel", name: ["VEX 3.25 in omni wheel", "Roue omni VEX 3,25 pouces", "Gurudumu la omni VEX inchi 3.25"], shape: { s: "wheel", dia: 83, width: 28, tire: "#3A3D42", hub: "#5B6068", kind: "omni" } },
  { kind: "k_v5traction", kit: "v5", role: "wheel", price: 20, search: "VEX 4 inch traction wheel", name: ["VEX 4 in traction wheel", "Roue de traction VEX 4 pouces", "Gurudumu la VEX inchi 4"], shape: { s: "wheel", dia: 101, width: 25, tire: "#2B2D31", hub: "#5B6068", kind: "traction" } },
  { kind: "k_v5gear84", kit: "v5", role: "gear", price: 6, search: "VEX 84 tooth high strength gear", name: ["VEX 84-tooth gear", "Engrenage VEX 84 dents", "Gia ya VEX meno 84"], shape: { s: "gear", teeth: 84, dia: 112, t: 6, color: "#8C9198", bore: "round", spokes: true } },
  { kind: "k_v5gear36", kit: "v5", role: "gear", price: 4, search: "VEX 36 tooth high strength gear", name: ["VEX 36-tooth gear", "Engrenage VEX 36 dents", "Gia ya VEX meno 36"], shape: { s: "gear", teeth: 36, dia: 49, t: 6, color: "#8C9198", bore: "round" } },
  { kind: "k_v5gear12", kit: "v5", role: "gear", price: 3, search: "VEX 12 tooth pinion", name: ["VEX 12-tooth pinion", "Pignon VEX 12 dents", "Gia ndogo ya VEX meno 12"], shape: { s: "gear", teeth: 12, dia: 17, t: 6, color: "#8C9198", bore: "square" } },
  { kind: "k_v5shaft", kit: "v5", role: "axle", price: 3, search: "VEX high strength shaft", name: ["VEX square shaft", "Axe carré VEX", "Mhimili wa mraba wa VEX"], spec: "⅛ in square steel", shape: { s: "axle", len: 150, dia: 3.2, color: STEEL, profile: "square" } },
  { kind: "k_v5optical", kit: "v5", role: "sensor", price: 50, search: "VEX V5 Optical Sensor", name: ["VEX optical sensor", "Capteur optique VEX", "Kihisi cha mwanga cha VEX"], spec: "colour, gestures, proximity", shape: { s: "sensor", w: 26, d: 26, h: 12, color: BLACK, eye: "color" } },
  { kind: "k_v5distance", kit: "v5", role: "sensor", price: 50, search: "VEX V5 Distance Sensor", name: ["VEX distance sensor", "Capteur de distance VEX", "Kihisi cha umbali cha VEX"], spec: "laser, 20–2000 mm", shape: { s: "sensor", w: 38, d: 26, h: 12, color: BLACK, eye: "tof" } },
  { kind: "k_v5inertial", kit: "v5", role: "sensor", price: 50, search: "VEX V5 Inertial Sensor", name: ["VEX inertial sensor", "Capteur inertiel VEX", "Kihisi cha mwelekeo cha VEX"], spec: "3-axis gyro + accelerometer", shape: { s: "sensor", w: 38, d: 26, h: 12, color: BLACK, eye: "two" } },
  { kind: "k_v5rotation", kit: "v5", role: "sensor", price: 50, search: "VEX V5 Rotation Sensor", name: ["VEX rotation sensor", "Capteur de rotation VEX", "Kihisi cha mzunguko cha VEX"], shape: { s: "sensor", w: 38, d: 38, h: 14, color: BLACK, eye: "magnet" } },
  { kind: "k_v5ai", kit: "v5", role: "camera", price: 200, search: "VEX AI Vision Sensor", name: ["VEX AI vision sensor", "Capteur de vision IA VEX", "Kihisi cha kuona AI cha VEX"], shape: { s: "sensor", w: 60, d: 32, h: 30, color: BLACK, eye: "lens" } },
  { kind: "k_v5standoffs", kit: "v5", role: "hardware", price: 12, search: "VEX standoff 8-32 kit", name: ["VEX standoffs and screws", "Entretoises et vis VEX", "Nguzo na skrubu za VEX"], spec: "8-32 thread", shape: { s: "standoff", len: 38, d: 6.4, color: "#B9BEC4", count: 4 } },

  // ─── VEX IQ ───
  { kind: "k_iqbrain", kit: "iq", role: "brain", price: 200, search: "VEX IQ Robot Brain 2nd generation", name: ["VEX IQ Brain", "Cerveau VEX IQ", "Ubongo wa VEX IQ"], spec: "12 smart ports, screen", shape: { s: "box", w: 108, d: 90, h: 36, color: "#2B2F36", screen: "#1A2A3A", accent: IQBLUE, ports: 12 } },
  { kind: "k_iqctl", kit: "iq", role: "gamepad", price: 80, search: "VEX IQ Controller", name: ["VEX IQ controller", "Manette VEX IQ", "Kidhibiti cha VEX IQ"], shape: { s: "gamepad", color: "#2B2F36", accent: IQBLUE } },
  { kind: "k_iqmotor", kit: "iq", role: "motor", price: 35, search: "VEX IQ Smart Motor", name: ["VEX IQ Smart Motor", "Moteur VEX IQ Smart", "Mota ya VEX IQ Smart"], shape: { s: "box", w: 48, d: 48, h: 24, color: "#2B2F36", accent: IQBLUE, r: 5 } },
  { kind: "k_iqbat", kit: "iq", role: "battery", price: 40, search: "VEX IQ Battery", name: ["VEX IQ battery", "Batterie VEX IQ", "Betri ya VEX IQ"], shape: { s: "battery", w: 48, d: 72, h: 24, color: "#2B2F36", band: IQBLUE } },
  { kind: "k_iqbeam8", kit: "iq", role: "structure", price: 4, search: "VEX IQ 1x8 beam", name: ["VEX IQ beam 1×8", "Poutre VEX IQ 1×8", "Boriti ya VEX IQ 1×8"], shape: { s: "beam", holes: 8, pitch: 12.7, w: 12.7, t: 6.4, color: "#A7ADB4" } },
  { kind: "k_iqbeam2x8", kit: "iq", role: "structure", price: 5, search: "VEX IQ 2x8 beam", name: ["VEX IQ beam 2×8", "Poutre VEX IQ 2×8", "Boriti ya VEX IQ 2×8"], shape: { s: "beam", holes: 8, pitch: 12.7, w: 25.4, t: 6.4, color: IQBLUE, double: true } },
  { kind: "k_iqplate", kit: "iq", role: "plate", price: 6, search: "VEX IQ 4x8 plate", name: ["VEX IQ plate 4×8", "Plaque VEX IQ 4×8", "Bamba la VEX IQ 4×8"], shape: { s: "plate", w: 101.6, d: 50.8, t: 4, color: "#5B6068", pitch: 12.7, hole: 4.6, r: 6 } },
  { kind: "k_iqpins", kit: "iq", role: "hardware", price: 8, search: "VEX IQ connector pins", name: ["VEX IQ connector pins", "Connecteurs VEX IQ", "Pini za kuunganisha VEX IQ"], shape: { s: "pins", color: "#5BA4E6", count: 10 } },
  { kind: "k_iqshaft", kit: "iq", role: "axle", price: 3, search: "VEX IQ shaft", name: ["VEX IQ shaft", "Axe VEX IQ", "Mhimili wa VEX IQ"], shape: { s: "axle", len: 100, dia: 3.2, color: "#3A3D42", profile: "square" } },
  { kind: "k_iqwheel", kit: "iq", role: "wheel", price: 6, search: "VEX IQ 200mm travel wheel", name: ["VEX IQ wheel (200 mm travel)", "Roue VEX IQ (200 mm par tour)", "Gurudumu la VEX IQ (mm 200 kwa mzunguko)"], shape: { s: "wheel", dia: 64, width: 18, tire: "#2B2D31", hub: "#A7ADB4", kind: "rubber" } },
  { kind: "k_iqomni", kit: "iq", role: "omni", price: 10, search: "VEX IQ omni wheel", name: ["VEX IQ omni wheel", "Roue omni VEX IQ", "Gurudumu la omni VEX IQ"], shape: { s: "wheel", dia: 64, width: 18, tire: "#2B2D31", hub: "#A7ADB4", kind: "omni" } },
  { kind: "k_iqgear", kit: "iq", role: "gear", price: 4, search: "VEX IQ 36 tooth gear", name: ["VEX IQ 36-tooth gear", "Engrenage VEX IQ 36 dents", "Gia ya VEX IQ meno 36"], shape: { s: "gear", teeth: 36, dia: 48, t: 6, color: "#D9DDE2", bore: "round" } },
  { kind: "k_iqdistance", kit: "iq", role: "sensor", price: 35, search: "VEX IQ Distance Sensor 2nd gen", name: ["VEX IQ distance sensor", "Capteur de distance VEX IQ", "Kihisi cha umbali cha VEX IQ"], shape: { s: "sensor", w: 26, d: 26, h: 14, color: "#2B2F36", eye: "tof" } },
  { kind: "k_iqoptical", kit: "iq", role: "sensor", price: 35, search: "VEX IQ Optical Sensor", name: ["VEX IQ optical sensor", "Capteur optique VEX IQ", "Kihisi cha mwanga cha VEX IQ"], shape: { s: "sensor", w: 26, d: 26, h: 14, color: "#2B2F36", eye: "color" } },
  { kind: "k_iqtouchled", kit: "iq", role: "sensor", price: 25, search: "VEX IQ Touch LED", name: ["VEX IQ Touch LED", "LED tactile VEX IQ", "LED ya kugusa VEX IQ"], spec: "a button that lights in any colour", shape: { s: "sensor", w: 26, d: 26, h: 14, color: "#2B2F36", eye: "dome" } },
  { kind: "k_iqbumper", kit: "iq", role: "sensor", price: 15, search: "VEX IQ Bumper Switch", name: ["VEX IQ bumper switch", "Contacteur pare-chocs VEX IQ", "Swichi ya bampa VEX IQ"], shape: { s: "sensor", w: 26, d: 26, h: 14, color: "#2B2F36", eye: "button" } },

  // ─── LEGO SPIKE Prime ───
  { kind: "k_spikehub", kit: "spike", role: "brain", price: 250, search: "LEGO SPIKE Prime Large Hub 45601", name: ["SPIKE Prime Large Hub", "Grand hub SPIKE Prime", "Kitovu kikubwa cha SPIKE Prime"], spec: "45601 · 6 ports, 5×5 light matrix", shape: { s: "box", w: 88, d: 56, h: 32, color: "#F5F5F2", top: SPK, matrix: true, ports: 6, button: "#F4F4F4", r: 6 } },
  { kind: "k_spikelarge", kit: "spike", role: "motor", price: 45, search: "LEGO SPIKE Large Angular Motor 45602", name: ["SPIKE large angular motor", "Grand moteur angulaire SPIKE", "Mota kubwa ya SPIKE"], spec: "45602, knows its own angle", shape: { s: "box", w: 64, d: 40, h: 40, color: "#F5F5F2", accent: "#2BA3E0", r: 6 } },
  { kind: "k_spikemedium", kit: "spike", role: "motor", price: 40, search: "LEGO SPIKE Medium Angular Motor 45603", name: ["SPIKE medium angular motor", "Moteur angulaire moyen SPIKE", "Mota ya kati ya SPIKE"], spec: "45603", shape: { s: "box", w: 48, d: 32, h: 32, color: "#F5F5F2", accent: "#2BA3E0", r: 6 } },
  { kind: "k_spikesmall", kit: "spike", role: "motor", price: 30, search: "LEGO SPIKE Essential Small Angular Motor", name: ["SPIKE small angular motor", "Petit moteur angulaire SPIKE", "Mota ndogo ya SPIKE"], shape: { s: "box", w: 40, d: 24, h: 24, color: "#F5F5F2", accent: "#2BA3E0", r: 5 } },
  { kind: "k_spikecolor", kit: "spike", role: "sensor", price: 40, search: "LEGO SPIKE Color Sensor 45605", name: ["SPIKE colour sensor", "Capteur de couleur SPIKE", "Kihisi cha rangi cha SPIKE"], spec: "45605", shape: { s: "sensor", w: 24, d: 24, h: 24, color: "#F5F5F2", eye: "color" } },
  { kind: "k_spikedistance", kit: "spike", role: "sensor", price: 45, search: "LEGO SPIKE Distance Sensor 45604", name: ["SPIKE distance sensor", "Capteur de distance SPIKE", "Kihisi cha umbali cha SPIKE"], spec: "45604, two eyes that light up", shape: { s: "sensor", w: 48, d: 24, h: 24, color: "#F5F5F2", eye: "eyes" } },
  { kind: "k_spikeforce", kit: "spike", role: "sensor", price: 40, search: "LEGO SPIKE Force Sensor 45606", name: ["SPIKE force sensor", "Capteur de force SPIKE", "Kihisi cha nguvu cha SPIKE"], spec: "45606, feels a push up to 10 N", shape: { s: "sensor", w: 24, d: 24, h: 32, color: "#F5F5F2", eye: "force" } },
  { kind: "k_beam15", kit: "spike", role: "structure", price: 1.5, search: "LEGO Technic beam 15 32278", name: ["Technic beam 15", "Poutre Technic 15", "Boriti ya Technic 15"], shape: { s: "beam", holes: 15, pitch: 8, w: 7.2, t: 7.2, color: TEAL } },
  { kind: "k_beam7", kit: "spike", role: "structure", price: 0.8, search: "LEGO Technic beam 7 32524", name: ["Technic beam 7", "Poutre Technic 7", "Boriti ya Technic 7"], shape: { s: "beam", holes: 7, pitch: 8, w: 7.2, t: 7.2, color: "#E14C8C" } },
  { kind: "k_frame57", kit: "spike", role: "structure", price: 2, search: "LEGO Technic frame 5x7 64179", name: ["Technic frame 5×7", "Cadre Technic 5×7", "Fremu ya Technic 5×7"], shape: { s: "frame", cols: 7, rows: 5, pitch: 8, t: 7.2, color: LEGO_GREY } },
  { kind: "k_axle5", kit: "spike", role: "axle", price: 0.5, search: "LEGO Technic axle 5", name: ["Technic axle 5", "Axe Technic 5", "Mhimili wa Technic 5"], shape: { s: "axle", len: 40, dia: 4.8, color: "#C62828", profile: "cross" } },
  { kind: "k_pins", kit: "spike", role: "hardware", price: 3, search: "LEGO Technic friction pin 2780", name: ["Technic pins (bag)", "Goupilles Technic (sachet)", "Pini za Technic (mfuko)"], shape: { s: "pins", color: "#1E2024", count: 10 } },
  { kind: "k_spikewheel", kit: "spike", role: "wheel", price: 4, search: "LEGO SPIKE wheel 56mm", name: ["SPIKE wheel 56 mm", "Roue SPIKE 56 mm", "Gurudumu la SPIKE mm 56"], shape: { s: "wheel", dia: 56, width: 14, tire: "#1E2024", hub: LEGO_GREY, kind: "rubber" } },
  { kind: "k_spikeball", kit: "spike", role: "caster", price: 2, search: "LEGO Technic ball caster", name: ["Technic ball wheel", "Roue à bille Technic", "Gurudumu la mpira la Technic"], shape: { s: "caster", kind: "ball", dia: 16 } },
  { kind: "k_gear24", kit: "spike", role: "gear", price: 0.6, search: "LEGO Technic gear 24 tooth", name: ["Technic gear 24", "Engrenage Technic 24", "Gia ya Technic 24"], shape: { s: "gear", teeth: 24, dia: 24, t: 4, color: LEGO_GREY, bore: "cross" } },
  { kind: "k_gear12", kit: "spike", role: "gear", price: 0.4, search: "LEGO Technic gear 12 tooth double bevel", name: ["Technic gear 12", "Engrenage Technic 12", "Gia ya Technic 12"], shape: { s: "gear", teeth: 12, dia: 13, t: 6, color: "#1E2024", bore: "cross" } },
  { kind: "k_gear36", kit: "spike", role: "gear", price: 0.9, search: "LEGO Technic gear 36 tooth", name: ["Technic gear 36", "Engrenage Technic 36", "Gia ya Technic 36"], shape: { s: "gear", teeth: 36, dia: 36, t: 4, color: "#1E2024", bore: "cross" } },
];

const BY_KIND = new Map(KIT_PARTS.map((p) => [p.kind, p]));
export function kitPart(kind: string | undefined): KitPart | undefined {
  return kind ? BY_KIND.get(kind) : undefined;
}

/** Footprint of a part on the mat (x across, z deep), before turning. */
export function kitSize(part: KitPart): [number, number] {
  const s = part.shape;
  switch (s.s) {
    case "plate": return [s.w, s.d];
    case "channel": return [s.len, s.w];
    case "extrusion": return [s.len, s.size];
    case "tube": return [s.len, s.w];
    case "beam": return [s.holes * s.pitch, s.w];
    case "frame": return [s.cols * s.pitch, s.rows * s.pitch];
    case "bracket": return s.pitch === 0 ? [s.w, s.a] : [s.w, s.a];
    case "wheel": return [s.width, s.dia];
    case "track": return [s.width * 2 + 60, s.len];
    case "motor": return [s.len + (s.gear?.len ?? 0) + 14, s.gear?.w ?? s.dia];
    case "tt": return [70, 22];
    case "box": return [s.w, s.d];
    case "servo": return [s.w + 14, s.d];
    case "gear": return [s.dia + 4, s.dia + 4];
    case "standoff": return [(s.count ?? 1) * 12, 12];
    case "battery": return [s.w, s.d];
    case "sensor": return [s.w, s.d];
    case "axle": return [s.len, Math.max(8, s.dia)];
    case "pins": return [s.count * 7, 16];
    case "caster": return [s.dia * 1.6, s.dia * 1.6];
    case "rocker": return [22, 15];
    case "gamepad": return [150, 95];
    case "slide": return [40, s.len];
    case "swerve": return [140, 140];
    case "breaker": return [60, 50];
    case "disc": return [s.dia, s.dia];
    case "pantilt": return [45, 40];
    case "holder": return [55, 22];
  }
}

/** Names and descriptions for the dictionaries (lab.part.<kind>, lab.about.<kind>). */
export function kitTexts(lang: 0 | 1 | 2): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of KIT_PARTS) {
    out[`lab.part.${p.kind}`] = p.name[lang];
    out[`lab.about.${p.kind}`] = ROLE_TEXT[p.role][lang] + (p.spec ? ` (${p.spec})` : "");
  }
  return out;
}
