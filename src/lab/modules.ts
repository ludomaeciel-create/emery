// Kit modules: the small boards found in Arduino starter kits and the
// "37 sensors" kits. Each one is described here once (its pins, its look, what
// it senses or drives, its words in three languages), and the bench, the
// netlist, the shelf, the schematic and the shopping list all read from it.
//
// They plug into the breadboard with a row of header pins (2.54 mm apart, in
// the order of `pins`). A relay also has screw terminals (COM, NO, NC) for
// wires. Behaviour is honest but simple: a sensor drives its pins from what the
// student sets in "This part" (tilt it, bring a magnet, how wet the soil is);
// an output reads its input pin and lights, beeps, buzzes or clicks.

/** How the top of the board looks (see makeModule in parts.ts). */
export type ModLook =
  | "tilt" | "reed" | "hall" | "flame" | "ir" | "touch" | "knock" | "shake" | "line"
  | "thermistor" | "water" | "soil" | "rain" | "gas" | "ldr" | "fsr" | "joystick"
  | "relay" | "laser" | "led2" | "led7" | "traffic" | "buzzer" | "vmotor"
  | "dip" | "seg7" | "tm1637" | "matrix" | "keypad" | "stepper" | "nema" | "irrecv" | "oled" | "board";

type T3 = [en: string, fr: string, sw: string];

export interface ModuleDef {
  kind: string;
  look: ModLook;
  /** Board colour, and its size on the mat (mm, x across the pins, z away from them). */
  pcb: string;
  w: number;
  d: number;
  /** Header pins, left to right. A chip (`dip`): pins by number, 1 to N (1 bottom left, counting round). */
  pins: string[];
  /** A chip or display with two rows of legs that straddles the breadboard's middle gap (rows e and f). */
  dip?: boolean;
  /** What the chip does (the netlist and the simulator have code for each). */
  chip?: "595" | "seg7" | "tm1637" | "max7219" | "keypad" | "stepper" | "stepdir" | "irrecv" | "oled";
  /** How many chips in one part (a "4 in 1" LED matrix has 4). */
  chips?: number;
  /** Where the header row sits along the board (mm from its centre). */
  headerX?: number;
  /** Too big for the breadboard: it sits on the mat and its pins take jumper wires directly. */
  wired?: boolean;
  /** Inputs the code drives with fast pulses (the simulator feeds these chips every pin change). */
  bus?: string[];
  /** Text printed on a chip. */
  marking?: string;
  /** Screw terminals for wires (relay contacts): name → local x, z. */
  terms?: Record<string, [number, number]>;
  /**
   * A sensor: the student's setting is `value` (0–1; a switch is 0 or 1).
   * `digital`: that pin goes HIGH (or LOW if activeLow) when value ≥ `at`.
   * `analog`: that pin's voltage is fn(value) × VCC.
   */
  sense?: {
    ctl: "toggle" | "hold" | "slider";
    /** Label of the control. */
    label: T3;
    /** Slider: shown as value × scale with this unit (e.g. 100 and "%"), with min/max of the shown number. */
    scale?: number;
    unit?: string;
    min?: number;
    start?: number;
    digital?: { pin: string; activeLow: boolean; at: number };
    analog?: { pin: string; fn: (v: number) => number };
  };
  /** A joystick: VRX, VRY follow two sliders, SW goes to GND while pressed. */
  joystick?: true;
  /** A two-legged part whose resistance follows the setting (force sensor): ohms(value). */
  variable?: { a: string; b: string; ohms: (v: number) => number };
  /** An output: each input pin is a load to GND; the part is on when its pin is above 2.5 V. */
  out?: { inputs: string[]; ohms: number; colors?: string[] };
  /** Needs VCC and GND wired to work. */
  powered: boolean;
  price: number;
  /** What to search for when buying it. */
  search: string;
  tags: string;
  name: T3;
  about: T3;
  /** One-line hint under the control. */
  hint?: T3;
  /** A board from the sensors and modules shelves (sensors.ts): its look and shelf. */
  board?: BoardInfo;
  /** An I2C part: its address, and the chip the lab answers for (if it has one). */
  i2c?: { addr: number; model?: I2cModel };
  /** Measures the circuit between two of its terminals (a shunt of `ohms`); `out` follows fn(amps, volts). */
  meter?: { a: string; b: string; ohms: number; out?: string; fn?: (amps: number, volts: number) => number; ref?: string };
  /** A second setting (value2), for sensors that read two things. */
  sense2?: { label: T3; scale?: number; unit?: string; min?: number; start?: number };
  /** Its wiring is checked, but what it reads or does is not simulated yet. */
  wiringOnly?: boolean;
  /** Logic gates inside a chip: each gate's input pins, then its output pin. */
  logic?: { fn: GateFn; gates: string[][] };
}

import { SENSOR_MODULES, type BoardInfo, type I2cModel } from "./sensors";
import { CHIP_MODULES, type GateFn } from "./everyday";

/** A KY-style 3-pin board: signal, VCC, GND. */
const KY = ["S", "VCC", "GND"];
/** A comparator board (LM393): analog and digital outputs. */
const LM393 = ["AO", "GND", "VCC", "DO"];

const BASE_MODULES: ModuleDef[] = [
  // ─── Chips and displays that straddle the breadboard ──────────────────────
  {
    kind: "hc595", look: "dip", chip: "595", dip: true, marking: "74HC595", pcb: "#16181B", w: 20, d: 8, powered: true, price: 0.3,
    pins: ["Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "Q7", "GND", "Q7S", "MR", "SHCP", "STCP", "OE", "DS", "Q0", "VCC"],
    search: "74HC595 shift register DIP-16", tags: "74hc595 595 shift register registre à décalage chip puce ic dip shiftout 8 outputs sorties",
    name: ["Shift register 74HC595", "Registre à décalage 74HC595", "Rejista ya kuhamisha 74HC595"],
    about: [
      "8 more outputs from 3 Arduino pins. shiftOut(DS, SHCP, MSBFIRST, b) sends a byte, then a pulse on STCP (the latch) puts it on Q0–Q7 at once. Wire VCC and MR to 5V, GND and OE to GND. Q7S goes to the next chip's DS to chain them. The notch marks pin 1's end.",
      "8 sorties de plus avec 3 broches. shiftOut(DS, SHCP, MSBFIRST, b) envoie un octet, puis une impulsion sur STCP (le verrou) le met sur Q0–Q7 d'un coup. VCC et MR au 5V, GND et OE au GND. Q7S va au DS de la puce suivante pour les enchaîner. L'encoche marque le côté de la broche 1.",
      "Matokeo 8 zaidi kutoka pini 3 za Arduino. shiftOut(DS, SHCP, MSBFIRST, b) hutuma baiti, kisha mpigo kwenye STCP (kufuli) huiweka kwenye Q0–Q7 mara moja. VCC na MR kwa 5V, GND na OE kwa GND. Q7S huenda kwa DS ya chipu inayofuata kuziunganisha. Mfuo unaonyesha upande wa pini 1.",
    ],
  },
  {
    kind: "tm1637", look: "tm1637", chip: "tm1637", bus: ["CLK", "DIO"], pcb: "#1D5FA8", w: 42, d: 24, pins: ["CLK", "DIO", "VCC", "GND"], powered: true, price: 1.2,
    search: "TM1637 4 digit 7 segment display module", tags: "tm1637 4 digit quatre chiffres namba nne clock horloge saa display afficheur 7 segment colon",
    name: ["4-digit display (TM1637)", "Afficheur 4 chiffres (TM1637)", "Onyesho la namba 4 (TM1637)"],
    about: [
      "Four digits and a clock colon, driven by a TM1637 chip over two wires. #include <TM1637Display.h>, TM1637Display display(CLK, DIO); then display.setBrightness(7); display.showNumberDec(1234); display.showNumberDecEx(1230, 0b01000000) lights the colon. Pins: CLK, DIO, VCC, GND.",
      "Quatre chiffres et les deux-points d'horloge, pilotés par une puce TM1637 sur deux fils. #include <TM1637Display.h>, TM1637Display display(CLK, DIO); puis display.setBrightness(7); display.showNumberDec(1234); display.showNumberDecEx(1230, 0b01000000) allume les deux-points. Broches : CLK, DIO, VCC, GND.",
      "Namba nne na nukta mbili za saa, zinazoendeshwa na chipu TM1637 kwa waya mbili. #include <TM1637Display.h>, TM1637Display display(CLK, DIO); kisha display.setBrightness(7); display.showNumberDec(1234); display.showNumberDecEx(1230, 0b01000000) huwasha nukta mbili. Pini: CLK, DIO, VCC, GND.",
    ],
  },
  {
    kind: "max7219", look: "matrix", chip: "max7219", chips: 1, bus: ["DIN", "CS", "CLK"], pcb: "#1D5FA8", w: 32, d: 44, pins: ["VCC", "GND", "DIN", "CS", "CLK"], powered: true, price: 2,
    search: "MAX7219 8x8 LED dot matrix module", tags: "max7219 8x8 led matrix matrice points dot ledcontrol display afficheur emoji heart coeur moyo",
    name: ["LED matrix 8×8 (MAX7219)", "Matrice LED 8×8 (MAX7219)", "Matriki ya LED 8×8 (MAX7219)"],
    about: [
      "64 red dots in 8 rows and 8 columns, driven by a MAX7219 chip. #include <LedControl.h>, LedControl lc(DIN, CLK, CS, 1); in setup lc.shutdown(0, false) (it starts asleep!), lc.setIntensity(0, 8); then lc.setLed(0, row, col, true) or lc.setRow(0, row, 0b10100101). Pins: VCC, GND, DIN, CS, CLK.",
      "64 points rouges en 8 lignes et 8 colonnes, pilotés par une puce MAX7219. #include <LedControl.h>, LedControl lc(DIN, CLK, CS, 1); dans setup lc.shutdown(0, false) (elle démarre éteinte !), lc.setIntensity(0, 8); puis lc.setLed(0, ligne, colonne, true) ou lc.setRow(0, ligne, 0b10100101). Broches : VCC, GND, DIN, CS, CLK.",
      "Nukta 64 nyekundu katika safu 8 na nguzo 8, zinazoendeshwa na chipu MAX7219. #include <LedControl.h>, LedControl lc(DIN, CLK, CS, 1); ndani ya setup lc.shutdown(0, false) (huanza ikiwa imelala!), lc.setIntensity(0, 8); kisha lc.setLed(0, safu, nguzo, true) au lc.setRow(0, safu, 0b10100101). Pini: VCC, GND, DIN, CS, CLK.",
    ],
  },
  {
    kind: "max7219x4", look: "matrix", chip: "max7219", chips: 4, wired: true, bus: ["DIN", "CS", "CLK"], pcb: "#1D5FA8", w: 128, d: 38, headerX: 54, pins: ["VCC", "GND", "DIN", "CS", "CLK"], powered: true, price: 5,
    search: "MAX7219 4 in 1 dot matrix module FC-16", tags: "max7219 4 in 1 32x8 led matrix matrice scrolling text texte défilant ujumbe fc-16 ledcontrol",
    name: ["LED matrix 32×8 (4 × MAX7219)", "Matrice LED 32×8 (4 × MAX7219)", "Matriki ya LED 32×8 (4 × MAX7219)"],
    about: [
      "Four 8×8 matrices in a row, four MAX7219 chips in a chain: room for scrolling text. LedControl lc(DIN, CLK, CS, 4); matrix 0 is the one next to the pins (on the right), 3 the far left. Wake each one: lc.shutdown(n, false). Pins: VCC, GND, DIN, CS, CLK.",
      "Quatre matrices 8×8 en ligne, quatre puces MAX7219 enchaînées : de quoi faire défiler du texte. LedControl lc(DIN, CLK, CS, 4); la matrice 0 est celle à côté des broches (à droite), la 3 tout à gauche. Réveille chacune : lc.shutdown(n, false). Broches : VCC, GND, DIN, CS, CLK.",
      "Matriki nne za 8×8 kwa mstari, chipu nne za MAX7219 zilizounganishwa: nafasi ya maandishi yanayotembea. LedControl lc(DIN, CLK, CS, 4); matriki 0 ni ile iliyo karibu na pini (kulia), 3 iko kushoto kabisa. Amsha kila moja: lc.shutdown(n, false). Pini: VCC, GND, DIN, CS, CLK.",
    ],
  },
  {
    kind: "keypad", look: "keypad", chip: "keypad", wired: true, powered: false, bus: ["R1", "R2", "R3", "R4", "C1", "C2", "C3", "C4"], pcb: "#1A1C20", w: 70, d: 104, pins: ["R1", "R2", "R3", "R4", "C1", "C2", "C3", "C4"], price: 1,
    search: "4x4 matrix membrane keypad", tags: "keypad clavier 4x4 matrix matrice membrane kibodi password code mot de passe nenosiri calculator calculatrice",
    name: ["Keypad 4×4", "Clavier 4×4", "Kibodi 4×4"],
    about: [
      "16 keys in 4 rows and 4 columns, on 8 wires (R1–R4, then C1–C4). #include <Keypad.h>, a char keys[4][4] map, byte rowPins[4] and colPins[4], Keypad pad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4); then char k = pad.getKey(); if (k) Serial.println(k); Click a key on the bench to press it while the code runs.",
      "16 touches en 4 lignes et 4 colonnes, sur 8 fils (R1–R4 puis C1–C4). #include <Keypad.h>, une table char keys[4][4], byte rowPins[4] et colPins[4], Keypad pad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4); puis char k = pad.getKey(); if (k) Serial.println(k); Clique une touche sur l'établi pour l'appuyer pendant que le code tourne.",
      "Vitufe 16 katika safu 4 na nguzo 4, kwenye waya 8 (R1–R4, kisha C1–C4). #include <Keypad.h>, jedwali char keys[4][4], byte rowPins[4] na colPins[4], Keypad pad = Keypad(makeKeymap(keys), rowPins, colPins, 4, 4); kisha char k = pad.getKey(); if (k) Serial.println(k); Bofya kitufe kwenye meza kukibonyeza msimbo ukiendeshwa.",
    ],
  },
  {
    kind: "oled", look: "oled", chip: "oled", bus: ["SDA", "SCL"], pcb: "#1F5FB0", w: 27, d: 28, pins: ["GND", "VCC", "SCL", "SDA"], powered: true, price: 3.5,
    search: "0.96 inch I2C OLED display SSD1306 128x64", tags: "oled screen écran skrini display ssd1306 128x64 0.96 i2c adafruit gfx graphics graphique",
    name: ["OLED screen 0.96\"", "Écran OLED 0,96\"", "Skrini ya OLED 0.96\""],
    about: [
      "A sharp little screen, 128 × 64 dots, for text, numbers, shapes and pictures. It talks over I2C: SDA to A4, SCL to A5, VCC to 5V, GND to GND. #include <Adafruit_GFX.h> and <Adafruit_SSD1306.h>; Adafruit_SSD1306 display(128, 64, &Wire, -1); display.begin(SSD1306_SWITCHCAPVCC, 0x3C); then clearDisplay, setTextSize, setTextColor(SSD1306_WHITE), setCursor, println, drawLine, drawRect, fillCircle… Nothing shows until display.display(). Its picture takes 1 KB of the Uno's 2 KB memory. Address 0x3C. Pins: GND, VCC, SCL, SDA.",
      "Un petit écran net, 128 × 64 points, pour du texte, des nombres, des formes et des images. Il parle en I2C : SDA sur A4, SCL sur A5, VCC sur 5V, GND sur GND. #include <Adafruit_GFX.h> et <Adafruit_SSD1306.h> ; Adafruit_SSD1306 display(128, 64, &Wire, -1); display.begin(SSD1306_SWITCHCAPVCC, 0x3C); puis clearDisplay, setTextSize, setTextColor(SSD1306_WHITE), setCursor, println, drawLine, drawRect, fillCircle… Rien n'apparaît avant display.display(). Son image prend 1 Ko des 2 Ko de mémoire de l'Uno. Adresse 0x3C. Broches : GND, VCC, SCL, SDA.",
      "Skrini ndogo safi, nukta 128 × 64, kwa maandishi, namba, maumbo na picha. Inazungumza kwa I2C: SDA kwa A4, SCL kwa A5, VCC kwa 5V, GND kwa GND. #include <Adafruit_GFX.h> na <Adafruit_SSD1306.h>; Adafruit_SSD1306 display(128, 64, &Wire, -1); display.begin(SSD1306_SWITCHCAPVCC, 0x3C); kisha clearDisplay, setTextSize, setTextColor(SSD1306_WHITE), setCursor, println, drawLine, drawRect, fillCircle… Hakuna kinachoonekana kabla ya display.display(). Picha yake inachukua KB 1 kati ya KB 2 za kumbukumbu ya Uno. Anwani 0x3C. Pini: GND, VCC, SCL, SDA.",
    ],
  },
  {
    kind: "irrecv", look: "irrecv", chip: "irrecv", bus: ["S"], pcb: "#202326", w: 15, d: 20, pins: ["S", "VCC", "GND"], powered: true, price: 1.5,
    search: "IR receiver module KY-022 VS1838B with remote", tags: "ir infrared infrarouge remote télécommande rimoti receiver récepteur vs1838b ky-022 tv irremote nec",
    name: ["IR receiver + remote", "Récepteur IR + télécommande", "Kipokezi IR + rimoti"],
    about: [
      "Reads the kit's infrared remote. S is HIGH, and goes LOW in fast flashes when a key is pressed (the NEC code). #include <IRremote.hpp>; IrReceiver.begin(11); then if (IrReceiver.decode()) { Serial.println(IrReceiver.decodedIRData.command, HEX); IrReceiver.resume(); } (CH- is 45). The older way works too: IRrecv irrecv(11); decode_results results; and results.value (CH- is FFA25D). Press the remote's keys here in \"This part\" while the code runs. Pins: S, VCC, GND.",
      "Lit la télécommande infrarouge du kit. S est HIGH et passe à LOW en flashs rapides quand on appuie sur une touche (le code NEC). #include <IRremote.hpp> ; IrReceiver.begin(11); puis if (IrReceiver.decode()) { Serial.println(IrReceiver.decodedIRData.command, HEX); IrReceiver.resume(); } (CH- donne 45). L'ancienne façon marche aussi : IRrecv irrecv(11); decode_results results; et results.value (CH- donne FFA25D). Appuie sur les touches de la télécommande ici, dans « Cette pièce », pendant que le code tourne. Broches : S, VCC, GND.",
      "Husoma rimoti ya infrared ya kit. S ni HIGH, na inakuwa LOW kwa miale ya haraka kitufe kikibonyezwa (msimbo wa NEC). #include <IRremote.hpp>; IrReceiver.begin(11); kisha if (IrReceiver.decode()) { Serial.println(IrReceiver.decodedIRData.command, HEX); IrReceiver.resume(); } (CH- ni 45). Njia ya zamani pia inafanya kazi: IRrecv irrecv(11); decode_results results; na results.value (CH- ni FFA25D). Bonyeza vitufe vya rimoti hapa kwenye \"Kipuri hiki\" msimbo ukiendeshwa. Pini: S, VCC, GND.",
    ],
  },
  {
    kind: "stepper", look: "stepper", chip: "stepper", wired: true, bus: ["IN1", "IN2", "IN3", "IN4"], pcb: "#1E7A3C", w: 35, d: 32, pins: ["IN1", "IN2", "IN3", "IN4", "GND", "VCC"], powered: true, price: 2.5,
    search: "28BYJ-48 stepper motor with ULN2003 driver board", tags: "stepper moteur pas à pas mota hatua 28byj-48 uln2003 stepper.h clock horloge door porte robot arm bras",
    name: ["Stepper motor + ULN2003", "Moteur pas à pas + ULN2003", "Mota ya hatua + ULN2003"],
    about: [
      "A motor that turns in tiny exact steps: 2048 steps make one full turn. The ULN2003 board switches its 4 coils (its lights A–D show which). #include <Stepper.h>; Stepper motor(2048, 8, 10, 9, 11); (IN1, IN3, IN2, IN4: in plain order it only shakes); motor.setSpeed(10); motor.step(512); is a quarter turn. Top speed about 15 turns a minute. Pins: IN1–IN4, GND (−), VCC (+ 5 V).",
      "Un moteur qui tourne par tout petits pas exacts : 2048 pas font un tour. La carte ULN2003 commande ses 4 bobines (ses lumières A–D montrent lesquelles). #include <Stepper.h> ; Stepper motor(2048, 8, 10, 9, 11); (IN1, IN3, IN2, IN4 : dans l'ordre simple il ne fait que vibrer) ; motor.setSpeed(10); motor.step(512); fait un quart de tour. Vitesse max environ 15 tours par minute. Broches : IN1–IN4, GND (−), VCC (+ 5 V).",
      "Mota inayozunguka kwa hatua ndogo kamili: hatua 2048 ni mzunguko mmoja. Bodi ya ULN2003 huwasha koili zake 4 (taa zake A–D zinaonyesha zipi). #include <Stepper.h>; Stepper motor(2048, 8, 10, 9, 11); (IN1, IN3, IN2, IN4: kwa mpangilio wa kawaida inatetemeka tu); motor.setSpeed(10); motor.step(512); ni robo mzunguko. Kasi ya juu karibu mizunguko 15 kwa dakika. Pini: IN1–IN4, GND (−), VCC (+ 5 V).",
    ],
  },
  {
    kind: "nema17", look: "nema", chip: "stepdir", wired: true, bus: ["STEP", "DIR"], pcb: "#3B2A7A", w: 30, d: 24, pins: ["STEP", "DIR", "VDD", "GND", "VMOT", "GMOT"], powered: true, price: 14,
    search: "NEMA 17 stepper motor 42mm with A4988 driver", tags: "stepper moteur pas à pas mota hatua nema17 nema 17 42mm a4988 drv8825 3d printer imprimante cnc step dir accelstepper",
    name: ["NEMA 17 stepper + A4988", "Moteur pas à pas NEMA 17 + A4988", "Mota ya hatua NEMA 17 + A4988"],
    about: [
      "The strong stepper of 3D printers and CNC machines: 200 steps make one turn (1.8° each). The A4988 driver moves it one step for each pulse on STEP; DIR chooses the way (HIGH one way, LOW the other). digitalWrite(dirPin, HIGH); then for 200 times: digitalWrite(stepPin, HIGH); delayMicroseconds(800); digitalWrite(stepPin, LOW); delayMicroseconds(800); is one turn. Faster than about 1,000 steps a second it skips. Pins: STEP, DIR, VDD (5 V), GND, and VMOT + GMOT for the motor's own 8–35 V battery (12 V is typical).",
      "Le moteur pas à pas costaud des imprimantes 3D et des CNC : 200 pas font un tour (1,8° chacun). Le driver A4988 l'avance d'un pas à chaque impulsion sur STEP ; DIR choisit le sens (HIGH dans un sens, LOW dans l'autre). digitalWrite(dirPin, HIGH); puis 200 fois : digitalWrite(stepPin, HIGH); delayMicroseconds(800); digitalWrite(stepPin, LOW); delayMicroseconds(800); fait un tour. Au-delà d'environ 1 000 pas par seconde il saute des pas. Broches : STEP, DIR, VDD (5 V), GND, et VMOT + GMOT pour la batterie du moteur, 8–35 V (souvent 12 V).",
      "Mota ya hatua yenye nguvu ya printa za 3D na mashine za CNC: hatua 200 ni mzunguko mmoja (1.8° kila moja). Kiendeshaji A4988 huisogeza hatua moja kwa kila mpigo kwenye STEP; DIR huchagua upande (HIGH upande mmoja, LOW mwingine). digitalWrite(dirPin, HIGH); kisha mara 200: digitalWrite(stepPin, HIGH); delayMicroseconds(800); digitalWrite(stepPin, LOW); delayMicroseconds(800); ni mzunguko mmoja. Zaidi ya hatua 1,000 kwa sekunde inaruka hatua. Pini: STEP, DIR, VDD (5 V), GND, na VMOT + GMOT kwa betri ya mota yenyewe ya 8–35 V (kawaida 12 V).",
    ],
  },
  {
    kind: "seg7", look: "seg7", chip: "seg7", dip: true, pcb: "#16181B", w: 13, d: 19, powered: false, price: 0.3,
    pins: ["E", "D", "COM", "C", "DP", "B", "A", "COM2", "F", "G"],
    search: "5161AS 1 digit 7 segment display common cathode", tags: "7 segment seven sept segments display afficheur digit chiffre namba 5161as common cathode",
    name: ["7-segment display", "Afficheur 7 segments", "Onyesho la sehemu 7"],
    about: [
      "Eight LEDs in the shape of an 8 (segments A–G and the dot DP), with one shared minus (COM, common cathode: both COM pins to GND). Each segment needs its own resistor (220 Ω) from an Arduino pin. Top legs: G F COM A B; bottom legs: E D COM C DP.",
      "Huit LED en forme de 8 (segments A–G et le point DP) avec un moins commun (COM, cathode commune : les deux COM au GND). Chaque segment a besoin de sa résistance (220 Ω) depuis une broche. Pattes du haut : G F COM A B ; du bas : E D COM C DP.",
      "LED nane zenye umbo la 8 (sehemu A–G na nukta DP), na hasi moja ya pamoja (COM: COM zote mbili kwa GND). Kila sehemu inahitaji kipinga chake (220 Ω) kutoka pini ya Arduino. Miguu ya juu: G F COM A B; ya chini: E D COM C DP.",
    ],
  },
  // ─── Switch-like sensors ───────────────────────────────────────────────────
  {
    kind: "tilt", look: "tilt", pcb: "#202326", w: 15, d: 20, pins: KY, powered: true, price: 0.6,
    search: "KY-020 tilt switch module", tags: "tilt ball switch sw-520d ky-020 inclinaison bascule kuinama",
    sense: { ctl: "toggle", label: ["Tilt it", "L'incliner", "Kiinamishe"], digital: { pin: "S", activeLow: false, at: 0.5 } },
    name: ["Tilt sensor", "Capteur d'inclinaison", "Kihisi kuinama"],
    about: ["A little ball rolls inside: S goes HIGH when the board is tilted, LOW when it stands flat. Read it with digitalRead. Pins: S, VCC, GND.", "Une petite bille roule dedans : S passe à HIGH quand la carte est penchée, LOW à plat. Lis-le avec digitalRead. Broches : S, VCC, GND.", "Mpira mdogo huviringika ndani: S inakuwa HIGH bodi ikiinamishwa, LOW ikiwa sawa. Isome kwa digitalRead. Pini: S, VCC, GND."],
  },
  {
    kind: "reed", look: "reed", pcb: "#202326", w: 15, d: 26, pins: KY, powered: true, price: 0.8,
    search: "KY-021 reed switch module", tags: "reed switch magnet aimant ky-021 interrupteur sumaku door porte mlango",
    sense: { ctl: "toggle", label: ["Magnet near", "Aimant proche", "Sumaku karibu"], digital: { pin: "S", activeLow: true, at: 0.5 } },
    name: ["Reed switch (magnet)", "Interrupteur reed (aimant)", "Swichi ya sumaku (reed)"],
    about: ["Two thin metal blades in a glass tube touch when a magnet comes close: S goes LOW. Used on doors and windows. Pins: S, VCC, GND.", "Deux lames dans un tube de verre se touchent quand un aimant approche : S passe à LOW. Utilisé sur les portes et fenêtres. Broches : S, VCC, GND.", "Vipande viwili vya chuma ndani ya kioo hugusana sumaku ikikaribia: S inakuwa LOW. Hutumika kwenye milango. Pini: S, VCC, GND."],
  },
  {
    kind: "hall", look: "hall", pcb: "#202326", w: 15, d: 20, pins: KY, powered: true, price: 0.6,
    search: "KY-003 hall magnetic sensor module", tags: "hall effect a3144 magnetic magnétique ky-003 magnet aimant sumaku speed vitesse",
    sense: { ctl: "toggle", label: ["Magnet near", "Aimant proche", "Sumaku karibu"], digital: { pin: "S", activeLow: true, at: 0.5 } },
    name: ["Hall sensor (magnet)", "Capteur à effet Hall", "Kihisi Hall (sumaku)"],
    about: ["A chip that feels a magnet without touching it: S goes LOW near the magnet's south pole. Count wheel turns with it. Pins: S, VCC, GND.", "Une puce qui sent un aimant sans le toucher : S passe à LOW près du pôle sud. Sert à compter les tours d'une roue. Broches : S, VCC, GND.", "Chipu inayohisi sumaku bila kuigusa: S inakuwa LOW karibu na ncha ya kusini. Hesabu mizunguko ya gurudumu nayo. Pini: S, VCC, GND."],
  },
  {
    kind: "touch", look: "touch", pcb: "#C9302C", w: 15, d: 24, pins: ["SIG", "VCC", "GND"], powered: true, price: 0.5,
    search: "TTP223 capacitive touch sensor module", tags: "touch tactile ttp223 capacitive capacitif kugusa button bouton",
    sense: { ctl: "hold", label: ["Hold to touch", "Maintiens pour toucher", "Shikilia kugusa"], digital: { pin: "SIG", activeLow: false, at: 0.5 } },
    name: ["Touch sensor", "Capteur tactile", "Kihisi kugusa"],
    about: ["A button with no moving parts: SIG goes HIGH while a finger touches the pad. Pins: SIG, VCC, GND.", "Un bouton sans pièce mobile : SIG passe à HIGH tant qu'un doigt touche le rond. Broches : SIG, VCC, GND.", "Kitufe kisicho na sehemu zinazosogea: SIG inakuwa HIGH kidole kikigusa. Pini: SIG, VCC, GND."],
  },
  {
    kind: "knock", look: "knock", pcb: "#202326", w: 15, d: 22, pins: KY, powered: true, price: 0.6,
    search: "KY-031 knock sensor module", tags: "knock tap frapper ky-031 shock choc kugonga",
    sense: { ctl: "hold", label: ["Hold to knock", "Maintiens pour frapper", "Shikilia kugonga"], digital: { pin: "S", activeLow: true, at: 0.5 } },
    name: ["Knock sensor", "Capteur de choc", "Kihisi kugonga"],
    about: ["A spring inside touches the case when you knock: S goes LOW for a moment. Pins: S, VCC, GND.", "Un ressort touche le boîtier quand on frappe : S passe à LOW un instant. Broches : S, VCC, GND.", "Spring ndani hugusa ganda ukigonga: S inakuwa LOW kwa muda mfupi. Pini: S, VCC, GND."],
  },
  {
    kind: "shake", look: "shake", pcb: "#1D5FA8", w: 14, d: 30, pins: ["DO", "GND", "VCC"], powered: true, price: 0.8,
    search: "SW-420 vibration sensor module", tags: "vibration shake secouer sw-420 earthquake séisme tetemeko mtetemo",
    sense: { ctl: "hold", label: ["Hold to shake", "Maintiens pour secouer", "Shikilia kutikisa"], digital: { pin: "DO", activeLow: false, at: 0.5 } },
    name: ["Vibration sensor", "Capteur de vibration", "Kihisi mtetemo"],
    about: ["DO goes HIGH while the board shakes (an alarm, a machine that runs). Pins: DO, GND, VCC.", "DO passe à HIGH quand la carte vibre (alarme, machine en marche). Broches : DO, GND, VCC.", "DO inakuwa HIGH bodi ikitetemeka (kengele, mashine inayofanya kazi). Pini: DO, GND, VCC."],
  },
  {
    kind: "irobst", look: "ir", pcb: "#1D5FA8", w: 14, d: 32, pins: ["OUT", "GND", "VCC"], powered: true, price: 0.6,
    search: "FC-51 IR obstacle avoidance sensor", tags: "ir infrared infrarouge obstacle fc-51 avoidance évitement robot kizuizi",
    sense: { ctl: "toggle", label: ["Something in front", "Objet devant", "Kitu mbele"], digital: { pin: "OUT", activeLow: true, at: 0.5 } },
    name: ["IR obstacle sensor", "Capteur d'obstacle IR", "Kihisi kizuizi IR"],
    about: ["Sends invisible light and sees it bounce back: OUT goes LOW when something is 2–30 cm in front. Robots use it to stop. Pins: OUT, GND, VCC.", "Envoie une lumière invisible et la voit revenir : OUT passe à LOW quand un objet est à 2–30 cm. Les robots l'utilisent pour s'arrêter. Broches : OUT, GND, VCC.", "Hutuma mwanga usioonekana na kuuona ukirudi: OUT inakuwa LOW kitu kikiwa sm 2–30 mbele. Roboti huutumia kusimama. Pini: OUT, GND, VCC."],
  },
  {
    kind: "line", look: "line", pcb: "#1D5FA8", w: 12, d: 30, pins: ["VCC", "GND", "OUT"], powered: true, price: 0.6,
    search: "TCRT5000 line tracking sensor module", tags: "line follower suiveur de ligne tcrt5000 tracking black noir mstari robot",
    sense: { ctl: "toggle", label: ["Black line under it", "Ligne noire dessous", "Mstari mweusi chini"], digital: { pin: "OUT", activeLow: false, at: 0.5 } },
    name: ["Line sensor", "Capteur de ligne", "Kihisi mstari"],
    about: ["Looks down at the floor: white reflects its light, black does not. OUT is HIGH over a black line. Two of them make a line-following robot. Pins: VCC, GND, OUT.", "Regarde le sol : le blanc renvoie sa lumière, le noir non. OUT est HIGH sur une ligne noire. Deux capteurs font un robot suiveur de ligne. Broches : VCC, GND, OUT.", "Hutazama sakafu: nyeupe huakisi mwanga, nyeusi haiakisi. OUT ni HIGH juu ya mstari mweusi. Viwili hufanya roboti ifuate mstari. Pini: VCC, GND, OUT."],
  },
  // ─── Sensors with a level (analog, and a digital threshold) ────────────────
  {
    kind: "flame", look: "flame", pcb: "#1D5FA8", w: 14, d: 32, pins: LM393, powered: true, price: 0.8,
    search: "flame sensor module KY-026 / LM393", tags: "flame fire feu flamme moto ky-026 infrared ir",
    sense: { ctl: "slider", label: ["Flame nearby", "Flamme proche", "Moto karibu"], scale: 100, unit: "%", start: 0, digital: { pin: "DO", activeLow: true, at: 0.5 }, analog: { pin: "AO", fn: (v) => 0.95 - 0.85 * v } },
    name: ["Flame sensor", "Capteur de flamme", "Kihisi moto"],
    about: ["Sees the infrared light of a flame. AO drops as the flame gets closer (analogRead); DO goes LOW past the blue knob's level. Pins: AO, GND, VCC, DO.", "Voit la lumière infrarouge d'une flamme. AO baisse quand la flamme approche (analogRead) ; DO passe à LOW au-delà du réglage du bouton bleu. Broches : AO, GND, VCC, DO.", "Huona mwanga wa infrared wa moto. AO hushuka moto ukikaribia (analogRead); DO inakuwa LOW ukipita kiwango cha kitufe cha bluu. Pini: AO, GND, VCC, DO."],
  },
  {
    kind: "thermistor", look: "thermistor", pcb: "#202326", w: 15, d: 20, pins: KY, powered: true, price: 0.5,
    search: "KY-013 NTC thermistor module", tags: "thermistor thermistance ntc ky-013 temperature température joto analog",
    sense: {
      ctl: "slider", label: ["Temperature", "Température", "Joto"], scale: 100, unit: "°C", start: 0.25,
      // 10 kΩ NTC (B = 3950) under a 10 kΩ resistor: the voltage rises as it gets warmer. value × 100 = °C.
      analog: { pin: "S", fn: (v) => { const t = v * 100 + 273.15; const r = 10_000 * Math.exp(3950 * (1 / t - 1 / 298.15)); return 10_000 / (r + 10_000); } },
    },
    name: ["Thermistor (temperature)", "Thermistance (température)", "Thermistor (joto)"],
    about: ["A resistor that changes with heat. S rises as it gets warmer: at 25 °C it reads about 512 with analogRead. Pins: S, VCC, GND.", "Une résistance qui change avec la chaleur. S monte quand il fait plus chaud : à 25 °C, analogRead donne environ 512. Broches : S, VCC, GND.", "Kipinga kinachobadilika na joto. S hupanda joto likiongezeka: kwa 25 °C analogRead inatoa karibu 512. Pini: S, VCC, GND."],
  },
  {
    kind: "water", look: "water", pcb: "#C9302C", w: 20, d: 62, pins: ["S", "VCC", "GND"], powered: true, price: 0.6,
    search: "water level sensor module", tags: "water level niveau d'eau maji kiwango rain tank réservoir analog",
    sense: { ctl: "slider", label: ["Water depth", "Profondeur d'eau", "Kina cha maji"], scale: 100, unit: "%", start: 0, analog: { pin: "S", fn: (v) => 0.02 + 0.68 * v } },
    name: ["Water level sensor", "Capteur de niveau d'eau", "Kihisi kiwango cha maji"],
    about: ["The copper lines in the water carry a little current: S rises the deeper it sits (analogRead about 0 when dry, about 700 when full). Pins: S, VCC, GND.", "Les pistes de cuivre dans l'eau laissent passer un peu de courant : S monte avec la profondeur (analogRead vers 0 à sec, vers 700 plein). Broches : S, VCC, GND.", "Mistari ya shaba ndani ya maji hupitisha umeme kidogo: S hupanda kadri kina kinavyoongezeka (analogRead karibu 0 ikiwa kavu, 700 ikijaa). Pini: S, VCC, GND."],
  },
  {
    kind: "soil", look: "soil", pcb: "#202326", w: 20, d: 60, pins: LM393, powered: true, price: 0.8,
    search: "FC-28 soil moisture sensor", tags: "soil moisture humidité du sol udongo unyevu plant plante mmea garden jardin bustani fc-28",
    sense: { ctl: "slider", label: ["Soil wetness", "Humidité du sol", "Unyevu wa udongo"], scale: 100, unit: "%", start: 0.3, digital: { pin: "DO", activeLow: true, at: 0.4 }, analog: { pin: "AO", fn: (v) => 0.98 - 0.68 * v } },
    name: ["Soil moisture sensor", "Capteur d'humidité du sol", "Kihisi unyevu wa udongo"],
    about: ["Push the fork into the soil. AO drops as the soil gets wetter (dry ≈ 1000, wet ≈ 300 with analogRead); DO goes LOW when wet. Water a plant by itself! Pins: AO, GND, VCC, DO.", "Plante la fourche dans la terre. AO baisse quand le sol est plus humide (sec ≈ 1000, mouillé ≈ 300 avec analogRead) ; DO passe à LOW si humide. Arrose une plante tout seul ! Broches : AO, GND, VCC, DO.", "Chomeka uma kwenye udongo. AO hushuka udongo ukiwa na maji zaidi (kavu ≈ 1000, mbichi ≈ 300 kwa analogRead); DO inakuwa LOW ukiwa na maji. Mwagilia mmea wenyewe! Pini: AO, GND, VCC, DO."],
  },
  {
    kind: "rain", look: "rain", pcb: "#202326", w: 40, d: 46, pins: LM393, powered: true, price: 0.8,
    search: "FC-37 / YL-83 rain sensor module", tags: "rain pluie mvua drop goutte fc-37 yl-83 weather météo",
    sense: { ctl: "slider", label: ["Rain on the plate", "Pluie sur la plaque", "Mvua kwenye bamba"], scale: 100, unit: "%", start: 0, digital: { pin: "DO", activeLow: true, at: 0.3 }, analog: { pin: "AO", fn: (v) => 0.98 - 0.8 * v } },
    name: ["Rain sensor", "Capteur de pluie", "Kihisi mvua"],
    about: ["Drops of rain join the lines on the plate: AO drops with more rain, DO goes LOW when it rains. Pins: AO, GND, VCC, DO.", "Les gouttes relient les pistes de la plaque : AO baisse avec la pluie, DO passe à LOW quand il pleut. Broches : AO, GND, VCC, DO.", "Matone ya mvua huunganisha mistari ya bamba: AO hushuka mvua ikiongezeka, DO inakuwa LOW mvua ikinyesha. Pini: AO, GND, VCC, DO."],
  },
  {
    kind: "mq2", look: "gas", pcb: "#202326", w: 22, d: 32, pins: LM393, powered: true, price: 1.5,
    search: "MQ-2 gas smoke sensor module", tags: "gas gaz smoke fumée moshi mq-2 mq2 lpg butane fire alarm alarme",
    sense: { ctl: "slider", label: ["Smoke / gas", "Fumée / gaz", "Moshi / gesi"], scale: 100, unit: "%", start: 0, digital: { pin: "DO", activeLow: true, at: 0.5 }, analog: { pin: "AO", fn: (v) => 0.08 + 0.82 * v } },
    name: ["Gas sensor MQ-2", "Capteur de gaz MQ-2", "Kihisi gesi MQ-2"],
    about: ["Smells smoke and cooking gas (it warms up inside). AO rises with more gas; DO goes LOW past the knob's level. Pins: AO, GND, VCC, DO.", "Sent la fumée et le gaz de cuisine (il chauffe dedans). AO monte avec le gaz ; DO passe à LOW au-delà du réglage. Broches : AO, GND, VCC, DO.", "Hunusa moshi na gesi ya kupikia (hupata joto ndani). AO hupanda gesi ikiongezeka; DO inakuwa LOW ukipita kiwango. Pini: AO, GND, VCC, DO."],
  },
  {
    kind: "mq135", look: "gas", pcb: "#1D5FA8", w: 22, d: 32, pins: LM393, powered: true, price: 2,
    search: "MQ-135 air quality sensor module", tags: "air quality qualité de l'air hewa mq-135 mq135 co2 pollution",
    sense: { ctl: "slider", label: ["Bad air", "Air pollué", "Hewa mbaya"], scale: 100, unit: "%", start: 0.1, digital: { pin: "DO", activeLow: true, at: 0.5 }, analog: { pin: "AO", fn: (v) => 0.1 + 0.8 * v } },
    name: ["Air quality sensor MQ-135", "Capteur de qualité d'air MQ-135", "Kihisi ubora wa hewa MQ-135"],
    about: ["Feels dirty air (smoke, CO₂, ammonia). AO rises when the air is worse; DO goes LOW past the knob's level. Pins: AO, GND, VCC, DO.", "Sent l'air sale (fumée, CO₂, ammoniac). AO monte quand l'air est pire ; DO passe à LOW au-delà du réglage. Broches : AO, GND, VCC, DO.", "Huhisi hewa chafu (moshi, CO₂, amonia). AO hupanda hewa ikiwa mbaya zaidi; DO inakuwa LOW ukipita kiwango. Pini: AO, GND, VCC, DO."],
  },
  {
    kind: "lightmod", look: "ldr", pcb: "#202326", w: 15, d: 20, pins: KY, powered: true, price: 0.5,
    search: "KY-018 photoresistor module", tags: "light lumière mwanga photoresistor ldr ky-018 module analog",
    sense: { ctl: "slider", label: ["Light", "Lumière", "Mwanga"], scale: 100, unit: "%", start: 0.6, analog: { pin: "S", fn: (v) => 0.95 - 0.85 * v } },
    name: ["Light module KY-018", "Module lumière KY-018", "Moduli ya mwanga KY-018"],
    about: ["A light sensor already wired with its resistor. S drops in bright light (analogRead: dark ≈ 970, bright ≈ 100). Pins: S, VCC, GND.", "Un capteur de lumière déjà câblé avec sa résistance. S baisse en pleine lumière (analogRead : noir ≈ 970, clair ≈ 100). Broches : S, VCC, GND.", "Kihisi mwanga kilichounganishwa tayari na kipinga chake. S hushuka kwenye mwanga mkali (analogRead: giza ≈ 970, mwanga ≈ 100). Pini: S, VCC, GND."],
  },
  {
    kind: "fsr", look: "fsr", pcb: "#202326", w: 12, d: 44, pins: ["1", "2"], powered: false, price: 4,
    search: "FSR402 force sensitive resistor", tags: "force pressure pression fsr fsr402 weight poids uzito shinikizo",
    variable: { a: "1", b: "2", ohms: (v) => (v <= 0.01 ? 10_000_000 : 300 + 100_000 * Math.pow(1 - v, 3)) },
    sense: { ctl: "slider", label: ["Press", "Pression", "Bonyeza"], scale: 100, unit: "%", start: 0 },
    name: ["Force sensor (FSR)", "Capteur de force (FSR)", "Kihisi nguvu (FSR)"],
    about: ["A pad whose resistance drops when you press it (very high when untouched, a few hundred Ω pressed hard). Put it with a 10 kΩ resistor to make a voltage for analogRead. Two legs, no direction.", "Une pastille dont la résistance baisse quand on appuie (très grande au repos, quelques centaines d'Ω très appuyée). Avec une résistance de 10 kΩ, elle donne une tension pour analogRead. Deux pattes, sans sens.", "Kibao ambacho upinzani wake hushuka ukibonyeza (mkubwa sana bila kuguswa, mamia ya Ω ukibonyeza sana). Kiweke na kipinga cha 10 kΩ kupata volti ya analogRead. Miguu miwili, bila mwelekeo."],
  },
  {
    kind: "joystick", look: "joystick", pcb: "#202326", w: 26, d: 34, pins: ["GND", "VCC", "VRX", "VRY", "SW"], powered: true, price: 1.2,
    search: "KY-023 joystick module", tags: "joystick manette ky-023 xy thumb stick game jeu mchezo",
    joystick: true,
    name: ["Joystick", "Joystick", "Joystick"],
    about: ["Two knobs in one stick. VRX and VRY give 0–1023 with analogRead (512 in the middle); SW is a button that connects to GND when you push the stick: use pinMode(pin, INPUT_PULLUP). Pins: GND, VCC, VRX, VRY, SW.", "Deux potentiomètres dans un manche. VRX et VRY donnent 0–1023 avec analogRead (512 au milieu) ; SW est un bouton relié à GND quand on enfonce : utilise pinMode(pin, INPUT_PULLUP). Broches : GND, VCC, VRX, VRY, SW.", "Visu viwili ndani ya kijiti kimoja. VRX na VRY hutoa 0–1023 kwa analogRead (512 katikati); SW ni kitufe kinachounganisha GND ukibonyeza kijiti: tumia pinMode(pin, INPUT_PULLUP). Pini: GND, VCC, VRX, VRY, SW."],
    hint: ["Move the stick with the two sliders; hold the button to press it.", "Bouge le manche avec les deux curseurs ; maintiens le bouton pour l'enfoncer.", "Sogeza kijiti kwa vitelezi viwili; shikilia kitufe kukibonyeza."],
  },
  // ─── Outputs ───────────────────────────────────────────────────────────────
  {
    kind: "relay", look: "relay", pcb: "#1D5FA8", w: 26, d: 50, pins: ["S", "VCC", "GND"], powered: true, price: 1.2,
    terms: { NC: [-6.5, 44], COM: [0, 44], NO: [6.5, 44] },
    out: { inputs: ["S"], ohms: 10_000 },
    search: "KY-019 5V 1-channel relay module", tags: "relay relais ky-019 switch interrupteur 220v lamp lampe pump pompe pampu taa",
    name: ["Relay module", "Module relais", "Moduli ya relay"],
    about: ["A switch that the Arduino turns on. S HIGH: it clicks, the red light goes on and COM joins NO (NC opens). Wire a lamp, a pump or a motor through COM and NO with its own battery. Pins: S, VCC, GND; screws NC, COM, NO.", "Un interrupteur commandé par l'Arduino. S à HIGH : il claque, la lumière rouge s'allume et COM rejoint NO (NC s'ouvre). Branche une lampe, une pompe ou un moteur entre COM et NO avec sa propre pile. Broches : S, VCC, GND ; bornes NC, COM, NO.", "Swichi inayowashwa na Arduino. S ikiwa HIGH: inalia 'klik', taa nyekundu inawaka na COM inaungana na NO (NC inafunguka). Unganisha taa, pampu au mota kupitia COM na NO na betri yake. Pini: S, VCC, GND; skrubu NC, COM, NO."],
  },
  {
    kind: "laser", look: "laser", pcb: "#202326", w: 15, d: 22, pins: ["S", "VCC", "GND"], powered: false, price: 0.8,
    out: { inputs: ["S"], ohms: 170 },
    search: "KY-008 laser module 650nm", tags: "laser ky-008 red rouge nyekundu beam rayon mwale security sécurité",
    name: ["Laser module", "Module laser", "Moduli ya leza"],
    about: ["A small red laser: it shines while S is HIGH (about 25 mA, fine for a pin). Never point it at eyes. The middle pin is not used; GND to GND. Pins: S, (VCC), GND.", "Un petit laser rouge : il brille tant que S est HIGH (environ 25 mA, ça va pour une broche). Ne le pointe jamais vers les yeux. La broche du milieu ne sert pas ; GND au GND. Broches : S, (VCC), GND.", "Leza ndogo nyekundu: inawaka S ikiwa HIGH (karibu mA 25, sawa kwa pini). Usiielekeze machoni kamwe. Pini ya katikati haitumiki; GND kwa GND. Pini: S, (VCC), GND."],
  },
  {
    kind: "led2", look: "led2", pcb: "#202326", w: 15, d: 20, pins: ["GND", "R", "G"], powered: false, price: 0.4,
    out: { inputs: ["R", "G"], ohms: 330, colors: ["#FF3B4E", "#22D36F"] },
    search: "KY-011 two color LED module", tags: "two colour bicolore led ky-011 red green rouge vert rangi mbili",
    name: ["Two-colour LED", "LED bicolore", "LED ya rangi mbili"],
    about: ["Red and green LEDs in one dome, with their resistors on the board. R HIGH: red; G HIGH: green; both: yellow-orange. Pins: GND, R, G.", "Une LED rouge et une verte dans le même dôme, avec leurs résistances. R à HIGH : rouge ; G : vert ; les deux : orangé. Broches : GND, R, G.", "LED nyekundu na kijani ndani ya kuba moja, na vipinga vyake. R HIGH: nyekundu; G HIGH: kijani; zote: rangi ya chungwa. Pini: GND, R, G."],
  },
  {
    kind: "led7", look: "led7", pcb: "#202326", w: 15, d: 20, pins: ["S", "VCC", "GND"], powered: false, price: 0.5,
    out: { inputs: ["S"], ohms: 330 },
    search: "KY-034 7 color flash LED module", tags: "7 colour flash led ky-034 rainbow arc-en-ciel upinde disco",
    name: ["7-colour flashing LED", "LED 7 couleurs clignotante", "LED ya rangi 7 inayomulika"],
    about: ["An LED with its own tiny chip: give S HIGH and it changes colour by itself. Pins: S, (VCC), GND.", "Une LED avec sa propre puce : mets S à HIGH et elle change de couleur toute seule. Broches : S, (VCC), GND.", "LED yenye chipu yake ndogo: ipe S HIGH na inabadilisha rangi yenyewe. Pini: S, (VCC), GND."],
  },
  {
    kind: "traffic", look: "traffic", pcb: "#202326", w: 12, d: 34, pins: ["R", "Y", "G", "GND"], powered: false, price: 0.6,
    out: { inputs: ["R", "Y", "G"], ohms: 330, colors: ["#FF3B4E", "#FFC21A", "#22D36F"] },
    search: "traffic light LED module", tags: "traffic light feu tricolore taa za barabarani module red yellow green",
    name: ["Traffic-light module", "Module feu tricolore", "Moduli ya taa za barabarani"],
    about: ["Red, yellow and green LEDs with their resistors already on the board: no breadboard wiring. Each pin HIGH lights its colour. Pins: R, Y, G, GND.", "Trois LED rouge, jaune et verte avec leurs résistances : pas de câblage sur la plaque. Chaque broche à HIGH allume sa couleur. Broches : R, Y, G, GND.", "LED nyekundu, njano na kijani pamoja na vipinga vyake: hakuna kuunganisha kwenye ubao. Kila pini HIGH inawasha rangi yake. Pini: R, Y, G, GND."],
  },
  {
    kind: "buzzmod", look: "buzzer", pcb: "#202326", w: 15, d: 22, pins: ["S", "VCC", "GND"], powered: false, price: 0.6,
    out: { inputs: ["S"], ohms: 200 },
    search: "KY-012 active buzzer module", tags: "buzzer module ky-012 beep bip kengele alarm",
    name: ["Buzzer module", "Module buzzer", "Moduli ya buzzer"],
    about: ["An active buzzer on a board: it beeps while S is HIGH. Pins: S, (VCC), GND.", "Un buzzer actif sur une carte : il bipe tant que S est HIGH. Broches : S, (VCC), GND.", "Buzzer hai kwenye bodi: inalia S ikiwa HIGH. Pini: S, (VCC), GND."],
  },
  {
    kind: "vmotor", look: "vmotor", pcb: "#202326", w: 18, d: 24, pins: ["IN", "VCC", "GND"], powered: true, price: 1,
    out: { inputs: ["IN"], ohms: 10_000 },
    search: "vibration motor module", tags: "vibration motor moteur vibreur phone téléphone simu mtetemo",
    name: ["Vibration motor", "Moteur vibreur", "Mota ya mtetemo"],
    about: ["The little motor that makes a phone buzz, with a transistor on the board: IN HIGH and it shakes. Pins: IN, VCC, GND.", "Le petit moteur qui fait vibrer un téléphone, avec un transistor sur la carte : IN à HIGH et il vibre. Broches : IN, VCC, GND.", "Mota ndogo inayotetemesha simu, na transistor kwenye bodi: IN HIGH na inatetemeka. Pini: IN, VCC, GND."],
  },
];

export const MODULES: ModuleDef[] = [...BASE_MODULES, ...SENSOR_MODULES, ...CHIP_MODULES];
const BY_KIND = new Map(MODULES.map((m) => [m.kind, m]));
export function moduleDef(kind: string | undefined): ModuleDef | undefined {
  return kind ? BY_KIND.get(kind) : undefined;
}

/** Local positions of the header pins (x along the row, z = 0). */
export function moduleLegs(def: ModuleDef): Record<string, [number, number]> {
  const n = def.pins.length;
  const hx = def.headerX ?? 0;
  if (def.dip) {
    // Pins 1…N/2 along row f (left to right), then back along row e (right to left).
    const half = n / 2;
    return Object.fromEntries(def.pins.map((p, i) => {
      const x = i < half ? (i - (half - 1) / 2) * 2.54 : ((half - 1) / 2 - (i - half)) * 2.54;
      return [p, [x, i < half ? 3.2 : -3.2] as [number, number]];
    }));
  }
  return Object.fromEntries(def.pins.map((p, i) => [p, [hx + (i - (n - 1) / 2) * 2.54, 0] as [number, number]]));
}

/** The module's starting setting. */
export function moduleStart(def: ModuleDef): number {
  return def.sense?.start ?? (def.joystick ? 0.5 : 0);
}

/** Words for the lab dictionaries: lab.part.<kind>, lab.about.<kind>, lab.mod.<kind>.label, .hint. */
export function moduleTexts(lang: 0 | 1 | 2): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of MODULES) {
    out[`lab.part.${m.kind}`] = m.name[lang];
    out[`lab.about.${m.kind}`] = m.about[lang];
    if (m.sense) out[`lab.mod.${m.kind}.label`] = m.sense.label[lang];
    if (m.sense2) out[`lab.mod.${m.kind}.label2`] = m.sense2.label[lang];
    if (m.hint) out[`lab.mod.${m.kind}.hint`] = m.hint[lang];
  }
  return out;
}

/** The 4×4 keypad's keys: labels, and where each key sits on the pad (local mm). */
export const KEYPAD_LABELS = ["123A", "456B", "789C", "*0#D"];
export const KEYPAD_X = [-24, -8, 8, 24];
export const KEYPAD_Z = [38, 56, 74, 92];
/** Which key is at local (x, z) on the pad, or null. */
export function keypadKey(x: number, z: number): [number, number] | null {
  const c = KEYPAD_X.findIndex((kx) => Math.abs(x - kx) < 7.5);
  const r = KEYPAD_Z.findIndex((kz) => Math.abs(z - kz) < 8.5);
  return r >= 0 && c >= 0 ? [r, c] : null;
}

/**
 * The kit's 21-key NEC remote ("Car MP3"): label and command, row by row.
 * Address 0x00. The old IRremote value is the 32 bits in the order they arrive.
 */
export const IR_KEYS: [string, number][][] = [
  [["CH-", 0x45], ["CH", 0x46], ["CH+", 0x47]],
  [["⏮", 0x44], ["⏭", 0x40], ["⏯", 0x43]],
  [["−", 0x07], ["+", 0x15], ["EQ", 0x09]],
  [["0", 0x16], ["100+", 0x19], ["200+", 0x0d]],
  [["1", 0x0c], ["2", 0x18], ["3", 0x5e]],
  [["4", 0x08], ["5", 0x1c], ["6", 0x5a]],
  [["7", 0x42], ["8", 0x52], ["9", 0x4a]],
];

/** A NEC frame (address, ~address, command, ~command, lowest bit first) as the 32 bits sent. */
export function necFrame(address: number, command: number): number {
  return ((address & 0xff) | ((~address & 0xff) << 8) | ((command & 0xff) << 16) | ((~command & 0xff) << 24)) >>> 0;
}

/** What the old IRremote library shows for a frame (results.value): the bits in arrival order. */
export function necOldValue(frame: number): number {
  let v = 0;
  for (let i = 0; i < 32; i++) v = ((v << 1) | ((frame >>> i) & 1)) >>> 0;
  return v;
}

/**
 * The receiver's output for one frame, as [high?, µs] steps (LOW while it sees
 * infrared): 9 ms mark, 4.5 ms space, 32 bits, a last mark. A repeat is 9 ms,
 * 2.25 ms, a mark.
 */
export function necWave(frame: number | null): [boolean, number][] {
  if (frame === null) return [[false, 9000], [true, 2250], [false, 562]];
  const out: [boolean, number][] = [[false, 9000], [true, 4500]];
  for (let i = 0; i < 32; i++) out.push([false, 562], [true, (frame >>> i) & 1 ? 1687 : 562]);
  out.push([false, 562]);
  return out;
}
