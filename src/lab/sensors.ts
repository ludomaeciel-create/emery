// Sensors and modules: the boards people buy for Arduino projects, sorted by
// what they sense or do. Each becomes a lab module (modules.ts) with a generic
// board look (sensormodels.ts). How far each one is simulated:
//  - digital / analog sensors: the student's setting drives the output pins
//    through the part's real curve (LM35: 10 mV/°C, ACS712: 185 mV/A…);
//  - current and voltage sensors measure the circuit through their terminals;
//  - I2C sensors with an Emery Lab library (MPU6050, BME280, BH1750, VL53L0X,
//    INA219, SHT31, AHT20, MLX90614) answer with real register values;
//  - other I2C parts answer on their address (an I2C scanner finds them) and
//    their wiring is checked; their readings are not simulated ("wiring" badge);
//  - modules that talk over UART or SPI, or carry power, are wiring checks.

import type { ModuleDef } from "./modules";

type T3 = [string, string, string];

export type SensorGroup = "current" | "distance" | "gas" | "light" | "magnetic" | "motion" | "pressure" | "soil" | "sound" | "temp" | "touch" | "body";
export type ModGroup = "wireless" | "time" | "power" | "audio" | "interface" | "relays" | "drivers" | "controls";

export const SENSOR_GROUPS: { id: SensorGroup; name: T3 }[] = [
  { id: "current", name: ["Current and power", "Courant et puissance", "Mkondo na nguvu"] },
  { id: "distance", name: ["Distance and presence", "Distance et présence", "Umbali na uwepo"] },
  { id: "gas", name: ["Gas and air quality", "Gaz et qualité de l'air", "Gesi na ubora wa hewa"] },
  { id: "light", name: ["Light and colour", "Lumière et couleur", "Mwanga na rangi"] },
  { id: "magnetic", name: ["Magnetic", "Magnétique", "Sumaku"] },
  { id: "motion", name: ["Motion and tilt (IMU)", "Mouvement et inclinaison (IMU)", "Mwendo na kuinama (IMU)"] },
  { id: "pressure", name: ["Pressure and weather", "Pression et météo", "Shinikizo na hali ya hewa"] },
  { id: "soil", name: ["Soil and water", "Sol et eau", "Udongo na maji"] },
  { id: "sound", name: ["Sound", "Son", "Sauti"] },
  { id: "temp", name: ["Temperature and humidity", "Température et humidité", "Joto na unyevu"] },
  { id: "touch", name: ["Touch, force and bend", "Toucher, force et flexion", "Kugusa, nguvu na kupinda"] },
  { id: "body", name: ["Heart and body", "Cœur et corps", "Moyo na mwili"] },
];

export const MOD_GROUPS: { id: ModGroup; name: T3 }[] = [
  { id: "wireless", name: ["Wireless and communication", "Sans fil et communication", "Bila waya na mawasiliano"] },
  { id: "time", name: ["Time, memory and storage", "Heure, mémoire et stockage", "Saa, kumbukumbu na hifadhi"] },
  { id: "power", name: ["Power modules", "Modules d'alimentation", "Moduli za umeme"] },
  { id: "audio", name: ["Audio and voice", "Audio et voix", "Sauti na usemi"] },
  { id: "interface", name: ["Interface and I/O", "Interface et entrées/sorties", "Kiolesura na I/O"] },
  { id: "relays", name: ["Relays and switches", "Relais et interrupteurs", "Releji na swichi"] },
  { id: "drivers", name: ["Motor and LED drivers", "Drivers moteur et LED", "Viendeshaji vya mota na LED"] },
  { id: "controls", name: ["Keys, knobs and controls", "Touches, boutons et commandes", "Vitufe, vifundo na vidhibiti"] },
];

/** What the student sets on a part (the slider's or button's name). */
const L: Record<string, T3> = {
  gas: ["Gas level", "Niveau de gaz", "Kiwango cha gesi"],
  smoke: ["Smoke / gas", "Fumée / gaz", "Moshi / gesi"],
  alcohol: ["Alcohol in the air", "Alcool dans l'air", "Pombe hewani"],
  dust: ["Dust in the air", "Poussière dans l'air", "Vumbi hewani"],
  light: ["Light", "Lumière", "Mwanga"],
  uv: ["UV index", "Indice UV", "Kiwango cha UV"],
  temp: ["Temperature", "Température", "Joto"],
  hum: ["Humidity", "Humidité", "Unyevu"],
  objTemp: ["Object temperature", "Température de l'objet", "Joto la kitu"],
  airTemp: ["Air temperature", "Température de l'air", "Joto la hewa"],
  dist: ["Distance", "Distance", "Umbali"],
  near: ["Something in front", "Objet devant", "Kitu mbele"],
  motion: ["Someone moves", "Quelqu'un bouge", "Mtu anasogea"],
  magnet: ["Magnet near", "Aimant proche", "Sumaku karibu"],
  field: ["Magnetic field", "Champ magnétique", "Nguvu ya sumaku"],
  metal: ["Metal in front", "Métal devant", "Chuma mbele"],
  tilt: ["Tilt it", "L'incliner", "Kiinamishe"],
  tiltX: ["Tilt forward / back", "Inclinaison avant / arrière", "Inamisha mbele / nyuma"],
  tiltY: ["Tilt left / right", "Inclinaison gauche / droite", "Inamisha kushoto / kulia"],
  shake: ["Hold to shake", "Maintiens pour secouer", "Shikilia kutikisa"],
  sound: ["Loudness", "Volume du son", "Ukubwa wa sauti"],
  clap: ["Hold to clap", "Maintiens pour taper", "Shikilia kupiga makofi"],
  wet: ["Soil wetness", "Humidité du sol", "Unyevu wa udongo"],
  water: ["Water level", "Niveau d'eau", "Kiwango cha maji"],
  waterOn: ["Water reaches it", "L'eau l'atteint", "Maji yanaifikia"],
  rain: ["Rain on the plate", "Pluie sur la plaque", "Mvua kwenye bamba"],
  ph: ["pH of the water", "pH de l'eau", "pH ya maji"],
  tds: ["Salt in the water", "Sels dans l'eau", "Chumvi ndani ya maji"],
  turb: ["Muddy water", "Eau trouble", "Maji machafu"],
  flow: ["Water flowing", "L'eau coule", "Maji yanatiririka"],
  touch: ["Hold to touch", "Maintiens pour toucher", "Shikilia kugusa"],
  press: ["Hold to press", "Maintiens pour appuyer", "Shikilia kubonyeza"],
  force: ["Force", "Force", "Nguvu"],
  bend: ["Bend", "Flexion", "Kupinda"],
  flame: ["Flame nearby", "Flamme proche", "Moto karibu"],
  pressure: ["Pressure", "Pression", "Shinikizo"],
  line: ["Black line under it", "Ligne noire dessous", "Mstari mweusi chini"],
  beam: ["Beam blocked", "Faisceau coupé", "Mwale umezuiwa"],
  heart: ["Muscle effort", "Effort du muscle", "Juhudi ya misuli"],
  finger: ["Finger on it", "Doigt dessus", "Kidole juu yake"],
};

/** One sentence on what each kind of sensor feels. */
const WHAT: Record<string, T3> = {
  current: ["Measures the current through its two screw terminals: put it in series with the load", "Mesure le courant qui passe par ses deux bornes : mets-le en série avec la charge", "Hupima mkondo unaopita kwenye skrubu zake mbili: iweke mfululizo na mzigo"],
  voltage: ["Measures a voltage up to 25 V on its terminals and divides it by 5 for the Arduino", "Mesure une tension jusqu'à 25 V sur ses bornes et la divise par 5 pour l'Arduino", "Hupima volti hadi 25 V kwenye skrubu zake na kuigawa kwa 5 kwa Arduino"],
  acCurrent: ["Clamps around an AC wire and measures its current (mains: ask an adult)", "Se fixe autour d'un fil alternatif et mesure son courant (secteur : demande à un adulte)", "Hufungwa kwenye waya wa AC na kupima mkondo wake (umeme wa nyumbani: muulize mtu mzima)"],
  power: ["Measures voltage, current and power of a circuit, over I2C", "Mesure la tension, le courant et la puissance d'un circuit, en I2C", "Hupima volti, mkondo na nguvu ya saketi, kwa I2C"],
  sonar: ["Sends a click of sound and times its echo", "Envoie un clic de son et chronomètre son écho", "Hutuma mlio wa sauti na kupima muda wa mwangwi wake"],
  tof: ["Times a pulse of invisible laser light to the target (millimetres)", "Chronomètre une impulsion de laser invisible jusqu'à la cible (millimètres)", "Hupima muda wa mwanga wa leza usioonekana hadi kitu (milimita)"],
  irDist: ["Infrared distance sensor: the closer the object, the higher the voltage", "Capteur de distance infrarouge : plus l'objet est proche, plus la tension monte", "Kihisi umbali cha infrared: kitu kikikaribia, volti hupanda"],
  irObst: ["Sends infrared light and sees it bounce back from something in front", "Envoie de l'infrarouge et le voit revenir sur un objet devant", "Hutuma infrared na kuuona ukirudi kutoka kitu kilicho mbele"],
  pir: ["Feels the body heat of a person moving", "Sent la chaleur d'une personne qui bouge", "Huhisi joto la mtu anayesogea"],
  radar: ["Microwave radar: sees movement even through thin walls", "Radar micro-ondes : voit le mouvement même à travers une cloison", "Rada ya microwave: huona mwendo hata kupitia ukuta mwembamba"],
  prox: ["Industrial proximity switch: it sees an object without touching it", "Détecteur de proximité industriel : il voit un objet sans le toucher", "Swichi ya ukaribu ya viwandani: huona kitu bila kukigusa"],
  beam: ["An infrared beam between two parts: it knows when something crosses", "Un faisceau infrarouge entre deux pièces : il sait quand on le coupe", "Mwale wa infrared kati ya sehemu mbili: hujua kitu kikiukatiza"],
  line: ["Looks down at the floor: white reflects, black does not", "Regarde le sol : le blanc renvoie la lumière, le noir non", "Hutazama sakafu: nyeupe huakisi, nyeusi haiakisi"],
  mq: ["Gas sensor with a heater inside (warm it up a few minutes)", "Capteur de gaz chauffé de l'intérieur (laisse-le chauffer quelques minutes)", "Kihisi gesi chenye hita ndani (kiache kipate joto dakika chache)"],
  airI2c: ["Digital air-quality sensor (CO₂, VOC) over I2C", "Capteur numérique de qualité d'air (CO₂, COV) en I2C", "Kihisi cha kidijitali cha ubora wa hewa (CO₂, VOC) kwa I2C"],
  dust: ["Counts dust in the air with a small light inside", "Compte la poussière de l'air avec une petite lumière dedans", "Huhesabu vumbi hewani kwa mwanga mdogo ndani"],
  ldr: ["Light sensor: its resistance drops in bright light", "Capteur de lumière : sa résistance baisse en pleine lumière", "Kihisi mwanga: upinzani wake hushuka kwenye mwanga mkali"],
  lightA: ["Analog light sensor: the voltage rises with light", "Capteur de lumière analogique : la tension monte avec la lumière", "Kihisi mwanga cha analogi: volti hupanda mwanga ukiongezeka"],
  lux: ["Digital light meter in lux, over I2C", "Luxmètre numérique en lux, en I2C", "Kipima mwanga cha kidijitali kwa lux, kwa I2C"],
  uv: ["Measures the sun's ultraviolet light (UV index)", "Mesure les ultraviolets du soleil (indice UV)", "Hupima mwanga wa urujuani wa jua (kiwango cha UV)"],
  color: ["Reads the colour of what is in front (red, green, blue)", "Lit la couleur de ce qui est devant (rouge, vert, bleu)", "Husoma rangi ya kitu kilicho mbele (nyekundu, kijani, bluu)"],
  gesture: ["Sees a hand wave up, down, left or right, and colour", "Voit un geste de la main (haut, bas, gauche, droite) et la couleur", "Huona mkono ukipunga juu, chini, kushoto au kulia, na rangi"],
  flame: ["Sees the infrared light of a flame", "Voit la lumière infrarouge d'une flamme", "Huona mwanga wa infrared wa moto"],
  hall: ["Hall chip: feels a magnet without touching it", "Puce à effet Hall : sent un aimant sans le toucher", "Chipu ya Hall: huhisi sumaku bila kuigusa"],
  hallA: ["Linear Hall sensor: the voltage follows the magnet's strength", "Capteur Hall linéaire : la tension suit la force de l'aimant", "Kihisi Hall cha mstari: volti hufuata nguvu ya sumaku"],
  reed: ["Two metal blades in glass touch when a magnet comes close", "Deux lames dans le verre se touchent près d'un aimant", "Vipande viwili vya chuma ndani ya kioo hugusana sumaku ikikaribia"],
  compass: ["3-axis compass: finds north from the Earth's magnetic field, over I2C", "Boussole 3 axes : trouve le nord grâce au champ terrestre, en I2C", "Dira ya mihimili 3: hupata kaskazini kwa sumaku ya dunia, kwa I2C"],
  imu: ["Feels tilt and acceleration (accelerometer) and turning (gyroscope), over I2C", "Sent l'inclinaison et l'accélération (accéléromètre) et la rotation (gyroscope), en I2C", "Huhisi kuinama na kuongeza kasi (accelerometer) na kuzunguka (gyroscope), kwa I2C"],
  accelA: ["Analog accelerometer: one voltage per axis", "Accéléromètre analogique : une tension par axe", "Accelerometer ya analogi: volti moja kwa kila mhimili"],
  tiltSw: ["A little ball inside rolls when the board tilts", "Une petite bille roule dedans quand la carte penche", "Mpira mdogo ndani huviringika bodi ikiinama"],
  vib: ["Feels shaking and knocks", "Sent les vibrations et les chocs", "Huhisi mitetemo na migongo"],
  encoder: ["Counts turns of a wheel or shaft", "Compte les tours d'une roue ou d'un axe", "Huhesabu mizunguko ya gurudumu au mhimili"],
  baro: ["Air pressure sensor (weather and height), over I2C", "Capteur de pression de l'air (météo et altitude), en I2C", "Kihisi shinikizo la hewa (hali ya hewa na urefu), kwa I2C"],
  bme: ["Temperature, humidity and air pressure in one chip, over I2C", "Température, humidité et pression dans une puce, en I2C", "Joto, unyevu na shinikizo la hewa kwenye chipu moja, kwa I2C"],
  pressA: ["Pressure transducer: the voltage follows the pressure (0.5–4.5 V)", "Capteur de pression : la tension suit la pression (0,5–4,5 V)", "Kihisi shinikizo: volti hufuata shinikizo (0.5–4.5 V)"],
  soilR: ["Fork pushed into the soil: wet soil lets more current through", "Fourche plantée dans la terre : un sol humide laisse passer plus de courant", "Uma uliochomekwa udongoni: udongo mbichi hupitisha mkondo zaidi"],
  soilC: ["Capacitive soil sensor: it does not rust like the forks", "Capteur de sol capacitif : il ne rouille pas comme les fourches", "Kihisi udongo cha capacitive: hakipati kutu kama uma"],
  water: ["The copper lines in the water carry a little current", "Les pistes de cuivre dans l'eau laissent passer un peu de courant", "Mistari ya shaba ndani ya maji hupitisha umeme kidogo"],
  float: ["A float switch: it closes when the water lifts it", "Un interrupteur à flotteur : il se ferme quand l'eau le soulève", "Swichi ya kuelea: hufunga maji yakiiinua"],
  rain: ["Drops of rain join the lines on the plate", "Les gouttes relient les pistes de la plaque", "Matone ya mvua huunganisha mistari ya bamba"],
  ph: ["pH probe: acid or base (pH 7 is neutral water)", "Sonde pH : acide ou basique (pH 7 = eau neutre)", "Kipimo cha pH: asidi au alkali (pH 7 ni maji ya kawaida)"],
  tds: ["Measures how much salt and minerals are in water (ppm)", "Mesure les sels et minéraux dans l'eau (ppm)", "Hupima chumvi na madini ndani ya maji (ppm)"],
  turb: ["Shines light through water to see how cloudy it is", "Éclaire l'eau pour voir si elle est trouble", "Huangaza mwanga kwenye maji kuona kama ni machafu"],
  flow: ["A little turbine in the pipe: pulses on the wire as water flows", "Une petite turbine dans le tuyau : des impulsions quand l'eau coule", "Turbine ndogo ndani ya bomba: mipigo kwenye waya maji yakitiririka"],
  mic: ["Microphone with an amplifier: the voltage swings with sound", "Micro avec amplificateur : la tension suit le son", "Maikrofoni na amplifaya: volti hubadilika na sauti"],
  micD: ["Sound sensor: the digital pin switches when it is loud", "Capteur de son : la broche numérique bascule quand c'est fort", "Kihisi sauti: pini ya kidijitali hubadilika sauti ikiwa kubwa"],
  micI2s: ["Digital (I2S) microphone for ESP32 boards", "Micro numérique (I2S) pour cartes ESP32", "Maikrofoni ya kidijitali (I2S) kwa bodi za ESP32"],
  voice: ["Recognises spoken commands you teach it", "Reconnaît des commandes vocales que tu lui apprends", "Hutambua amri za sauti unazoifundisha"],
  ntc: ["NTC thermistor: its resistance drops when it warms up", "Thermistance CTN : sa résistance baisse quand elle chauffe", "Thermistor NTC: upinzani wake hushuka likipata joto"],
  lm35: ["Analog temperature chip: 10 mV for every °C", "Puce de température analogique : 10 mV par °C", "Chipu ya joto ya analogi: 10 mV kwa kila °C"],
  tmp36: ["Analog temperature chip: 0.5 V at 0 °C, then 10 mV per °C", "Puce de température analogique : 0,5 V à 0 °C, puis 10 mV par °C", "Chipu ya joto ya analogi: 0.5 V kwa 0 °C, kisha 10 mV kwa °C"],
  tempI2c: ["Digital temperature and humidity sensor, over I2C", "Capteur numérique de température et d'humidité, en I2C", "Kihisi cha kidijitali cha joto na unyevu, kwa I2C"],
  onewire: ["Digital temperature on one wire (OneWire, with a 4.7 kΩ pull-up)", "Température numérique sur un seul fil (OneWire, avec 4,7 kΩ de rappel)", "Joto la kidijitali kwa waya mmoja (OneWire, na kipinga 4.7 kΩ)"],
  thermo: ["Thermocouple amplifier: very hot things, up to 1000 °C", "Amplificateur de thermocouple : objets très chauds, jusqu'à 1000 °C", "Amplifaya ya thermocouple: vitu vya moto sana, hadi 1000 °C"],
  irTemp: ["Infrared thermometer: measures a surface's temperature without touching", "Thermomètre infrarouge : mesure une surface sans la toucher", "Kipima joto cha infrared: hupima joto la uso bila kugusa"],
  touch: ["A button with no moving part: a finger is enough", "Un bouton sans pièce mobile : un doigt suffit", "Kitufe kisicho na sehemu zinazosogea: kidole kinatosha"],
  touchPad: ["Touch keypad chip over I2C (12 pads)", "Puce de clavier tactile en I2C (12 touches)", "Chipu ya vitufe vya kugusa kwa I2C (vitufe 12)"],
  fsr: ["Force-sensing resistor: pressing harder lowers its resistance", "Résistance sensible à la force : plus on appuie, plus elle baisse", "Kipinga kinachohisi nguvu: ukibonyeza zaidi upinzani hushuka"],
  flex: ["Flex sensor: bending it raises its resistance", "Capteur de flexion : le plier augmente sa résistance", "Kihisi kupinda: ukikipinda upinzani hupanda"],
  load: ["Load cell amplifier: weighs things with a load cell (a kitchen scale)", "Amplificateur de jauge : pèse avec une cellule de charge (balance)", "Amplifaya ya load cell: hupima uzito (mizani ya jikoni)"],
  limit: ["A switch that something presses at the end of its travel", "Un interrupteur qu'un objet appuie en fin de course", "Swichi inayobonyezwa kitu kikifika mwisho wa safari"],
  pulse: ["Heart-beat sensor: shines light through the finger", "Capteur de pouls : éclaire à travers le doigt", "Kihisi mapigo ya moyo: huangaza mwanga kupitia kidole"],
  spo2: ["Heart rate and blood oxygen (SpO₂), over I2C", "Rythme cardiaque et oxygène du sang (SpO₂), en I2C", "Mapigo ya moyo na oksijeni ya damu (SpO₂), kwa I2C"],
  emg: ["Muscle sensor: the voltage rises when the muscle works", "Capteur de muscle : la tension monte quand le muscle travaille", "Kihisi misuli: volti hupanda misuli ikifanya kazi"],
  ecg: ["Heart signal (ECG) amplifier with three sticky pads", "Amplificateur du signal du cœur (ECG) avec trois électrodes", "Amplifaya ya ishara ya moyo (ECG) na vibandiko vitatu"],
  gsr: ["Skin sensor: sweat changes the skin's resistance (stress)", "Capteur de peau : la sueur change sa résistance (stress)", "Kihisi ngozi: jasho hubadilisha upinzani wa ngozi (msongo)"],
  finger: ["Fingerprint reader: learns and checks fingerprints (UART)", "Lecteur d'empreintes : apprend et vérifie des empreintes (UART)", "Kisoma alama za vidole: hujifunza na kukagua alama (UART)"],
};

/** What the pins do, by kind of simulation. */
const HOW = {
  dig: (pin: string, low: boolean): T3 => [`${pin} goes ${low ? "LOW" : "HIGH"} when it senses it (digitalRead).`, `${pin} passe à ${low ? "LOW" : "HIGH"} quand il le détecte (digitalRead).`, `${pin} inakuwa ${low ? "LOW" : "HIGH"} ikihisi (digitalRead).`],
  ana: (pin: string, up: boolean): T3 => [`${pin} ${up ? "rises" : "drops"} with it (analogRead).`, `${pin} ${up ? "monte" : "baisse"} avec (analogRead).`, `${pin} ${up ? "hupanda" : "hushuka"} pamoja nayo (analogRead).`],
  both: (a: string, up: boolean, d: string): T3 => [`${a} ${up ? "rises" : "drops"} with it (analogRead); ${d} goes LOW past the blue knob's level.`, `${a} ${up ? "monte" : "baisse"} avec (analogRead) ; ${d} passe à LOW au-delà du réglage du bouton bleu.`, `${a} ${up ? "hupanda" : "hushuka"} pamoja nayo (analogRead); ${d} inakuwa LOW ukipita kiwango cha kitufe cha bluu.`],
  i2c: (addr: number, lib: string): T3 => [`I2C address 0x${addr.toString(16).toUpperCase()}: SDA to A4, SCL to A5. In the lab: ${lib}`, `Adresse I2C 0x${addr.toString(16).toUpperCase()} : SDA sur A4, SCL sur A5. Dans le labo : ${lib}`, `Anwani ya I2C 0x${addr.toString(16).toUpperCase()}: SDA kwa A4, SCL kwa A5. Kwenye maabara: ${lib}`],
  wiring: ["In the lab its wiring is checked; its readings are not simulated yet.", "Dans le labo, son câblage est vérifié ; ses mesures ne sont pas encore simulées.", "Kwenye maabara nyaya zake hukaguliwa; vipimo vyake bado havijaigwa."] as T3,
  scan: ["it answers an I2C scanner; its readings are not simulated yet.", "il répond à un scanner I2C ; ses mesures ne sont pas encore simulées.", "inajibu skana ya I2C; vipimo vyake bado havijaigwa."] as T3,
  pins: ["Pins", "Broches", "Pini"] as T3,
};

/** The I2C chips the lab answers with real register values, and the library to use. */
export type I2cModel = "bh1750" | "mpu6050" | "ina219" | "vl53l0x" | "sht31" | "aht" | "bme280" | "mlx90614";
const LIB: Record<I2cModel, string> = {
  bh1750: "#include <BH1750.h>  BH1750 light; light.begin(); light.readLightLevel()",
  mpu6050: "#include <Adafruit_MPU6050.h>  mpu.begin(); mpu.getEvent(&a, &g, &t); a.acceleration.x",
  ina219: "#include <Adafruit_INA219.h>  ina.begin(); ina.getCurrent_mA(); ina.getBusVoltage_V()",
  vl53l0x: "#include <VL53L0X.h>  tof.init(); tof.readRangeSingleMillimeters()",
  sht31: "#include <Adafruit_SHT31.h>  sht.begin(0x44); sht.readTemperature(); sht.readHumidity()",
  aht: "#include <Adafruit_AHTX0.h>  aht.begin(); aht.getEvent(&hum, &temp); temp.temperature",
  bme280: "#include <Adafruit_BME280.h>  bme.begin(0x76); bme.readTemperature(); bme.readHumidity(); bme.readPressure()",
  mlx90614: "#include <Adafruit_MLX90614.h>  mlx.begin(); mlx.readObjectTempC(); mlx.readAmbientTempC()",
};

/** How a part's top looks (sensormodels.ts). */
export type BoardEl = "screen" | "strip" | "chip" | "dome" | "eyes" | "can" | "irpair" | "window" | "mic" | "terminal" | "fork" | "pad" | "led" | "coil" | "probe" | "lens" | "disc" | "antenna" | "sd" | "plate" | "box" | "button" | "knob" | "keys" | "ring" | "pipe" | "clamp" | "sensor" | "blank";

/** The extra fields a sensor module carries (see modules.ts). */
export interface BoardInfo {
  el: BoardEl;
  /** Printed on the board. */
  label: string;
  /** Part of the shelf's sensor or module menu. */
  group: SensorGroup | ModGroup;
  shelf: "sensors" | "modules" | "screens" | "lights" | "boards";
}

/** The pin a board takes its power on, by the names boards use. */
export const SUPPLY_PINS = ["VCC", "VIN", "VDD", "VS", "V+", "5V", "+5V", "3V3", "3.3V"];

const C = { blue: "#1D5FA8", black: "#202326", red: "#C9302C", purple: "#5B2F86", green: "#1E7A3C", yellow: "#C9A21E", teal: "#0F7C80", white: "#E9E6DF" };
const LM393 = ["AO", "GND", "VCC", "DO"];
const I2C4 = ["VCC", "GND", "SCL", "SDA"];
const KY = ["S", "VCC", "GND"];

let out: ModuleDef[] = [];
type Base = { kind: string; pn: string; g: SensorGroup | ModGroup; el: BoardEl; pcb?: string; w?: number; d?: number; pins?: string[]; price: number; what: string; spec?: string; search?: string; tags?: string; shelf?: "sensors" | "modules" | "screens" | "lights" | "boards"; terms?: Record<string, [number, number]> };

function about(b: Base, how: T3): T3 {
  const w = WHAT[b.what];
  const pins = (b.pins ?? []).join(", ");
  return [0, 1, 2].map((i) => `${w[i]}${b.spec ? ` (${b.spec})` : ""}. ${how[i]} ${HOW.pins[i]}${i === 1 ? " :" : ":"} ${pins}${b.terms ? ` + ${Object.keys(b.terms).join(", ")}` : ""}.`) as T3;
}
function base(b: Base, how: T3, name?: T3): ModuleDef {
  const pins = b.pins ?? KY;
  const n = name ?? [b.pn, b.pn, b.pn];
  return {
    kind: b.kind, look: "board", pcb: b.pcb ?? C.blue, w: b.w ?? Math.max(16, pins.length * 2.54 + 6), d: b.d ?? 24, pins, powered: pins.includes("GND") && pins.some((x) => SUPPLY_PINS.includes(x)), price: b.price,
    search: b.search ?? `${b.pn} module`, tags: `${b.pn} ${b.tags ?? ""} ${b.what} ${b.g}`.toLowerCase(), name: n, about: about({ ...b, pins }, how), terms: b.terms,
    board: { el: b.el, label: b.pn.replace(/ \(.*\)$/, ""), group: b.g, shelf: b.shelf ?? "sensors" },
  } as ModuleDef;
}

/** A sensor with a digital output that switches. */
function dig(b: Base & { pin?: string; low?: boolean; ctl?: "toggle" | "hold"; label: string }) {
  const pin = b.pin ?? (b.pins ?? KY)[0];
  const m = base(b, HOW.dig(pin, !!b.low));
  m.sense = { ctl: b.ctl ?? "toggle", label: L[b.label], digital: { pin, activeLow: !!b.low, at: 0.5 } };
  out.push(m);
}
/** A sensor with an analog output (and maybe an LM393 digital output). fn: setting 0–1 → share of VCC. */
function ana(b: Base & { pin?: string; label: string; fn: (v: number) => number; scale?: number; unit?: string; min?: number; start?: number; dpin?: string; at?: number }) {
  const pin = b.pin ?? (b.pins ?? KY)[0];
  const up = b.fn(1) > b.fn(0);
  const m = base(b, b.dpin ? HOW.both(pin, up, b.dpin) : HOW.ana(pin, up));
  m.sense = { ctl: "slider", label: L[b.label], scale: b.scale ?? 100, unit: b.unit ?? "%", min: b.min, start: b.start ?? 0, analog: { pin, fn: b.fn }, digital: b.dpin ? { pin: b.dpin, activeLow: true, at: b.at ?? 0.5 } : undefined };
  out.push(m);
}
/** A two-legged part whose resistance follows the setting. */
function vr(b: Base & { label: string; ohms: (v: number) => number }) {
  const m = base({ ...b, pins: b.pins ?? ["1", "2"] }, ["Use it as half of a voltage divider with a 10 kΩ resistor (analogRead).", "Utilise-le comme moitié d'un pont diviseur avec 10 kΩ (analogRead).", "Kitumie kama nusu ya kigawa volti na kipinga cha 10 kΩ (analogRead)."]);
  m.powered = false;
  m.variable = { a: m.pins[0], b: m.pins[1], ohms: b.ohms };
  m.sense = { ctl: "slider", label: L[b.label], scale: 100, unit: "%", start: 0 };
  out.push(m);
}
/** An I2C part. With a model, the lab answers with real readings; without, only its address. */
function i2c(b: Base & { addr: number; model?: I2cModel; s1?: { label: string; scale: number; unit: string; min?: number; start: number }; s2?: { label: string; scale: number; unit: string; min?: number; start: number } }) {
  const pins = b.pins ?? I2C4;
  const m = base({ ...b, pins, d: b.d ?? 20 }, b.model ? HOW.i2c(b.addr, LIB[b.model]) : (HOW.i2c(b.addr, "").map((t, i) => t + HOW.scan[i]) as T3));
  m.i2c = { addr: b.addr, model: b.model };
  if (b.s1) m.sense = { ctl: "slider", label: L[b.s1.label], scale: b.s1.scale, unit: b.s1.unit, min: b.s1.min, start: b.s1.start };
  if (b.s2) m.sense2 = { label: L[b.s2.label], scale: b.s2.scale, unit: b.s2.unit, min: b.s2.min, start: b.s2.start };
  out.push(m);
}
/** A part whose readings are not simulated: its power wiring is still checked. */
function wiring(b: Base) {
  const m = base(b, HOW.wiring);
  m.wiringOnly = true;
  out.push(m);
}

// ─── Current and power ─────────────────────────────────────────────────────
const IP = { "IP+": [-4, 40], "IP-": [4, 40] } as Record<string, [number, number]>;
for (const [a, sens] of [[5, 0.185], [20, 0.1], [30, 0.066]] as const) {
  const m = base({ kind: `acs712_${a}a`, pn: `ACS712 ${a}A`, g: "current", el: "chip", pcb: C.red, w: 18, d: 44, pins: ["VCC", "OUT", "GND"], price: 1.5, what: "current", spec: `±${a} A, ${sens * 1000} mV/A, 2.5 V at 0 A`, terms: IP, tags: "current courant mkondo hall" },
    HOW.ana("OUT", true));
  m.meter = { a: "IP+", b: "IP-", ohms: 0.01, out: "OUT", fn: (amps) => 2.5 + sens * amps };
  out.push(m);
}
{
  const m = base({ kind: "voltsensor", pn: "Voltage sensor 0–25 V", g: "current", el: "blank", pcb: C.red, w: 16, d: 28, pins: ["S", "+", "-"], price: 0.6, what: "voltage", spec: "30 kΩ + 7.5 kΩ", terms: { VCC: [-3, 24], GND: [3, 24] }, tags: "voltage tension volti divider pont diviseur battery batterie" },
    HOW.ana("S", true));
  m.powered = false;
  m.meter = { a: "VCC", b: "GND", ohms: 37_500, out: "S", fn: (_a, volts) => volts / 5, ref: "-" };
  out.push(m);
}
{
  const m = base({ kind: "max471", pn: "MAX471", g: "current", el: "chip", pcb: C.purple, w: 20, d: 30, pins: ["VT", "AT", "GND"], price: 2, what: "current", spec: "0–3 A, 1 V/A on AT", terms: { "VIN": [-4, 26], "VOUT": [4, 26] }, tags: "current courant voltage" },
    HOW.ana("AT", true));
  m.powered = false;
  m.meter = { a: "VIN", b: "VOUT", ohms: 0.035, out: "AT", fn: (amps) => Math.min(5, Math.abs(amps)), ref: "GND" };
  out.push(m);
}
{
  const m = base({ kind: "ina219", pn: "INA219", g: "current", el: "chip", pcb: C.purple, w: 24, d: 24, pins: ["VCC", "GND", "SCL", "SDA", "VIN-", "VIN+"], price: 2, what: "power", spec: "26 V, ±3.2 A, 0.1 Ω shunt", tags: "current courant power puissance i2c" },
    HOW.i2c(0x40, LIB.ina219));
  m.i2c = { addr: 0x40, model: "ina219" };
  m.meter = { a: "VIN+", b: "VIN-", ohms: 0.1 };
  out.push(m);
}
i2c({ kind: "ina226", pn: "INA226", g: "current", el: "chip", pcb: C.purple, price: 3, what: "power", spec: "36 V, 16-bit", addr: 0x40 });
i2c({ kind: "ina3221", pn: "INA3221", g: "current", el: "chip", pcb: C.purple, price: 4, what: "power", spec: "3 channels", addr: 0x40 });
wiring({ kind: "zmct103c", pn: "ZMCT103C", g: "current", el: "coil", pcb: C.blue, pins: ["VCC", "GND", "OUT"], price: 2.5, what: "acCurrent", spec: "5 A AC" });
wiring({ kind: "sct013", pn: "SCT-013 30A", g: "current", el: "clamp", pcb: C.black, pins: ["L", "K"], price: 6, what: "acCurrent", spec: "30 A AC clamp" });
wiring({ kind: "wcs1800", pn: "WCS1800", g: "current", el: "coil", pcb: C.blue, pins: ["VCC", "GND", "AO", "DO"], price: 4, what: "current", spec: "35 A, hole sensor" });
wiring({ kind: "pzem004t", pn: "PZEM-004T", g: "current", el: "box", pcb: C.green, w: 30, d: 40, pins: ["5V", "RX", "TX", "GND"], price: 9, what: "acCurrent", spec: "AC energy meter, UART" });

// ─── Distance and presence ─────────────────────────────────────────────────
for (const [k, pn, sp] of [["vl53l0x", "VL53L0X", "up to 2 m"], ["vl53l0x_gy", "GY-VL53L0XV2", "up to 2 m"]] as const)
  i2c({ kind: k, pn, g: "distance", el: "window", pcb: C.purple, price: 4, what: "tof", spec: sp, addr: 0x29, model: "vl53l0x", s1: { label: "dist", scale: 2000, unit: "mm", start: 0.2 } });
i2c({ kind: "vl53l1x", pn: "VL53L1X", g: "distance", el: "window", pcb: C.purple, price: 9, what: "tof", spec: "up to 4 m", addr: 0x29 });
i2c({ kind: "vl6180x", pn: "VL6180X", g: "distance", el: "window", pcb: C.purple, price: 6, what: "tof", spec: "up to 20 cm", addr: 0x29 });
wiring({ kind: "tfluna", pn: "TF-Luna LiDAR", g: "distance", el: "box", pcb: C.black, w: 35, d: 21, pins: ["5V", "RX", "TX", "GND"], price: 22, what: "tof", spec: "0.2–8 m, UART" });
wiring({ kind: "tfmini", pn: "TF-Mini Plus LiDAR", g: "distance", el: "box", pcb: C.black, w: 35, d: 18, pins: ["5V", "RX", "TX", "GND"], price: 40, what: "tof", spec: "0.1–12 m, UART" });
wiring({ kind: "jsnsr04t", pn: "JSN-SR04T waterproof", g: "distance", el: "probe", pcb: C.green, pins: ["5V", "TRIG", "ECHO", "GND"], price: 6, what: "sonar", spec: "25–450 cm, waterproof" });
wiring({ kind: "us100", pn: "US-100", g: "distance", el: "eyes", pcb: C.green, w: 44, d: 20, pins: ["VCC", "TRIG", "ECHO", "GND", "GND2"], price: 4, what: "sonar", spec: "2–450 cm, temperature-corrected" });
wiring({ kind: "rcwl1601", pn: "RCWL-1601", g: "distance", el: "eyes", pcb: C.blue, w: 44, d: 20, pins: ["VCC", "TRIG", "ECHO", "GND"], price: 2, what: "sonar", spec: "3.3 V HC-SR04" });
for (const [k, pn, near, far, price] of [["gp2y0a21", "Sharp GP2Y0A21YK0F", 10, 80, 7], ["gp2y0a02", "Sharp GP2Y0A02YK0F", 20, 150, 9], ["gp2y0a41", "Sharp GP2Y0A41SK0F", 4, 30, 7], ["gp2y0a710", "Sharp GP2Y0A710K0F", 100, 550, 18]] as const) {
  // Output ≈ k / cm^0.86: about 2.4 V near, 0.4 V far.
  const kk = 2.4 * near ** 0.86;
  ana({ kind: k, pn, g: "distance", el: "irpair", pcb: C.black, w: 30, d: 14, pins: ["VO", "GND", "VCC"], price, what: "irDist", spec: `${near}–${far} cm`, label: "dist", unit: "cm", scale: far - near, min: near, start: 0.3, fn: (v) => Math.min(3, kk / (near + v * (far - near)) ** 0.86) / 5 });
}
for (const [k, pn, sp, low] of [["fc51", "FC-51", "2–30 cm", true], ["tcrt5000_obst", "TCRT5000 obstacle", "1–25 mm", true], ["e18d80nk", "E18-D80NK", "3–80 cm, NPN", true], ["ky032", "KY-032", "2–40 cm, enable pin", true]] as const)
  dig({ kind: k, pn, g: "distance", el: "irpair", pins: ["OUT", "GND", "VCC"], price: k === "e18d80nk" ? 5 : 0.7, what: "irObst", spec: sp, low, label: "near" });
for (const [k, pn, sp] of [["hcsr501", "HC-SR501", "3–7 m, 2 knobs"], ["hcsr505", "HC-SR505 mini", "3 m"], ["am312", "AM312 mini", "3–5 m, 3.3 V out"], ["ky022pir", "D203S PIR board", "5 m"]] as const)
  dig({ kind: k, pn, g: "distance", el: "dome", pcb: C.green, w: 24, d: 32, pins: ["VCC", "OUT", "GND"], pin: "OUT", price: 1.5, what: "pir", spec: sp, label: "motion" });
for (const [k, pn, sp] of [["rcwl0516", "RCWL-0516", "5–7 m, 360°"], ["hb100", "HB100 Doppler", "10.5 GHz"], ["ld2410", "HLK-LD2410", "24 GHz, still people too"]] as const)
  dig({ kind: k, pn, g: "distance", el: k === "rcwl0516" ? "antenna" : "box", pcb: k === "rcwl0516" ? C.blue : C.black, w: 18, d: 36, pins: k === "rcwl0516" ? ["3V3", "GND", "OUT", "VIN", "CDS"] : ["VCC", "GND", "OUT"], pin: "OUT", price: k === "hb100" ? 6 : 2, what: "radar", spec: sp, label: "motion" });
for (const [k, pn, sp, low] of [["lj12a3_4_z", "LJ12A3-4-Z/BX inductive", "4 mm, metal only, NPN", true], ["lj18a3_8_z", "LJ18A3-8-Z/BX capacitive", "8 mm, any material, NPN", true], ["lj12a3_4_z_ay", "LJ12A3-4-Z/AY inductive", "4 mm, PNP", false]] as const)
  dig({ kind: k, pn, g: "distance", el: "probe", pcb: C.black, w: 14, d: 50, pins: ["BRN", "BLK", "BLU"], pin: "BLK", price: 3, what: "prox", spec: sp, low, label: "metal" });
dig({ kind: "irbeam3mm", pn: "IR break beam 3 mm", g: "distance", el: "irpair", pcb: C.black, pins: ["VCC", "GND", "OUT"], pin: "OUT", price: 2, what: "beam", spec: "25 cm", low: false, label: "beam" });
dig({ kind: "irbeam5mm", pn: "IR break beam 5 mm", g: "distance", el: "irpair", pcb: C.black, pins: ["VCC", "GND", "OUT"], pin: "OUT", price: 3, what: "beam", spec: "50 cm", low: false, label: "beam" });
dig({ kind: "slotopto", pn: "Slot sensor (H206 / FC-03)", g: "distance", el: "irpair", pcb: C.blue, pins: ["VCC", "GND", "DO", "AO"], pin: "DO", price: 0.8, what: "encoder", spec: "speed disc", low: false, label: "beam" });
for (const [k, pn, n] of [["tcrt5000", "TCRT5000 line", 1], ["tcrt5000_3", "3-channel line sensor", 3], ["tcrt5000_5", "5-channel line sensor (TCRT5000)", 5], ["qtr8a", "QTR-8A reflectance array", 8]] as const) {
  if (n === 1) dig({ kind: k, pn, g: "distance", el: "irpair", pins: ["VCC", "GND", "OUT"], pin: "OUT", price: 0.6, what: "line", label: "line" });
  else wiring({ kind: k, pn, g: "distance", el: "irpair", w: n * 7 + 8, d: 16, pins: ["VCC", "GND", ...Array.from({ length: n }, (_, i) => `OUT${i + 1}`)], price: n * 0.6, what: "line", spec: `${n} sensors` });
}

// ─── Gas and air quality ───────────────────────────────────────────────────
const MQ: [string, string, string, number][] = [
  ["mq3", "MQ-3", "alcohol in the breath", 1.8], ["mq4", "MQ-4", "methane (natural gas)", 1.8], ["mq5", "MQ-5", "LPG and natural gas", 1.8], ["mq6", "MQ-6", "LPG, butane", 1.8],
  ["mq7", "MQ-7", "carbon monoxide (CO)", 2], ["mq8", "MQ-8", "hydrogen", 2.5], ["mq9", "MQ-9", "CO and flammable gas", 2], ["mq131", "MQ-131", "ozone", 9], ["mq136", "MQ-136", "hydrogen sulphide", 9],
  ["mq137", "MQ-137", "ammonia", 9], ["mq138", "MQ-138", "benzene, toluene, alcohol", 9], ["mq214", "MQ-214", "methane, heavy duty", 8], ["mq303a", "MQ-303A", "alcohol, small", 4],
];
for (const [k, pn, sp, price] of MQ)
  ana({ kind: k, pn, g: "gas", el: "can", pcb: k === "mq3" ? C.blue : C.black, w: 22, d: 32, pins: LM393, price, what: "mq", spec: sp, label: k === "mq3" || k === "mq303a" ? "alcohol" : "gas", dpin: "DO", fn: (v) => 0.08 + 0.82 * v, search: `${pn} gas sensor module` });
for (const [k, pn, addr, sp, price] of [["ccs811", "CCS811", 0x5a, "eCO₂ 400–8192 ppm, TVOC", 9], ["sgp30", "SGP30", 0x58, "eCO₂, TVOC", 9], ["sgp40", "SGP40", 0x59, "VOC index", 10], ["ens160", "ENS160", 0x53, "AQI, eCO₂, TVOC", 8], ["scd40", "SCD40", 0x62, "true CO₂ (photoacoustic)", 35], ["scd30", "SCD30", 0x61, "true CO₂ (NDIR)", 50], ["bme680", "BME680", 0x77, "gas, temperature, humidity, pressure", 12], ["bme688", "BME688", 0x77, "gas AI, temperature, humidity, pressure", 18], ["iaq_core", "AGS02MA", 0x1a, "TVOC", 6]] as const)
  i2c({ kind: k, pn, g: "gas", el: "chip", pcb: k.startsWith("scd") ? C.black : C.purple, price, what: "airI2c", spec: sp, addr });
wiring({ kind: "mhz19b", pn: "MH-Z19B CO₂", g: "gas", el: "box", pcb: C.green, w: 33, d: 20, pins: ["VIN", "GND", "RX", "TX", "PWM"], price: 20, what: "airI2c", spec: "NDIR CO₂ 0–5000 ppm, UART" });
wiring({ kind: "pms5003", pn: "PMS5003", g: "gas", el: "box", pcb: C.black, w: 38, d: 50, pins: ["VCC", "GND", "SET", "RX", "TX", "RST"], price: 15, what: "dust", spec: "PM1.0, PM2.5, PM10, UART" });
wiring({ kind: "sds011", pn: "SDS011", g: "gas", el: "box", pcb: C.black, w: 70, d: 70, pins: ["5V", "GND", "RX", "TX"], price: 20, what: "dust", spec: "PM2.5, PM10, UART" });
ana({ kind: "gp2y1014", pn: "Sharp GP2Y1014AU dust", g: "gas", el: "box", pcb: C.black, w: 46, d: 30, pins: ["VLED", "LGND", "LED", "SGND", "VO", "VCC"], pin: "VO", price: 8, what: "dust", spec: "0.5 V/(0.1 mg/m³)", label: "dust", fn: (v) => (0.6 + 3 * v) / 5 });
ana({ kind: "mics5524", pn: "MiCS-5524", g: "gas", el: "chip", pcb: C.purple, pins: ["5V", "GND", "EN", "A0"], pin: "A0", price: 12, what: "mq", spec: "CO, alcohol, VOC, no heater wait", label: "gas", fn: (v) => 0.1 + 0.8 * v });

// ─── Light and colour ──────────────────────────────────────────────────────
for (const [k, pn, addr] of [["bh1750", "BH1750 (GY-302)", 0x23], ["bh1750_dome", "BH1750 dome", 0x23]] as const)
  i2c({ kind: k, pn, g: "light", el: k === "bh1750_dome" ? "dome" : "chip", pcb: k === "bh1750_dome" ? C.black : C.blue, pins: ["VCC", "GND", "SCL", "SDA", "ADDR"], price: 1.5, what: "lux", spec: "1–65535 lux", addr, model: "bh1750", s1: { label: "light", scale: 2000, unit: "lux", start: 0.15 } });
for (const [k, pn, addr, sp, price] of [["tsl2561", "TSL2561", 0x39, "lux, infrared", 5], ["tsl2591", "TSL2591", 0x29, "very dark to sunlight", 7], ["veml7700", "VEML7700", 0x10, "0–120000 lux", 5], ["max44009", "MAX44009 (GY-49)", 0x4a, "0.045–188000 lux", 3], ["veml6075", "VEML6075", 0x10, "UVA, UVB", 6], ["ltr390", "LTR390", 0x53, "UV index and lux", 6], ["si1145", "SI1145", 0x60, "UV index, IR, visible", 9], ["tcs34725", "TCS34725", 0x29, "RGB colour, white LED", 5], ["apds9960", "APDS-9960", 0x39, "gesture, proximity, colour", 4], ["as7341", "AS7341", 0x39, "11-channel spectrum", 15], ["as7262", "AS7262", 0x49, "6 visible colours", 25]] as const) {
  const what = k === "tcs34725" || k.startsWith("as7") ? "color" : k === "apds9960" ? "gesture" : k === "veml6075" || k === "ltr390" || k === "si1145" ? "uv" : "lux";
  i2c({ kind: k, pn, g: "light", el: k === "tcs34725" ? "led" : "chip", pcb: C.purple, price, what, spec: sp, addr });
}
ana({ kind: "temt6000", pn: "TEMT6000", g: "light", el: "chip", pcb: C.blue, pins: ["VCC", "GND", "SIG"], pin: "SIG", price: 1.2, what: "lightA", spec: "phototransistor", label: "light", fn: (v) => 0.02 + 0.9 * v, start: 0.5 });
ana({ kind: "guva_s12sd", pn: "GUVA-S12SD", g: "light", el: "chip", pcb: C.purple, pins: ["GND", "VCC", "SIG"], pin: "SIG", price: 2.5, what: "uv", spec: "0.1 V per UV index", label: "uv", unit: "", scale: 11, fn: (v) => (v * 11 * 0.1) / 5 });
ana({ kind: "ml8511", pn: "ML8511", g: "light", el: "chip", pcb: C.purple, pins: ["3V3", "GND", "OUT", "EN"], pin: "OUT", price: 4, what: "uv", spec: "1 V at 0, 2.8 V at 15 mW/cm²", label: "uv", unit: "", scale: 11, fn: (v) => (1 + v * 1.4) / 5 });
for (const [k, pn, dark] of [["ldr_5528", "Photoresistor GL5528", 1e6], ["ldr_5516", "Photoresistor GL5516", 5e5], ["ldr_5539", "Photoresistor GL5539", 5e6]] as const)
  vr({ kind: k, pn, g: "light", el: "disc", price: 0.1, what: "ldr", spec: `${Math.round(dark / 1000)} kΩ dark`, label: "light", ohms: (v) => dark * Math.pow(10_000 / dark, Math.min(1, v * 1.4)), w: 10, d: 12 });
ana({ kind: "ky018b", pn: "Light module (LM393)", g: "light", el: "disc", pins: ["VCC", "GND", "DO", "AO"], pin: "AO", dpin: "DO", at: 0.6, price: 0.6, what: "ldr", spec: "3.3–5 V", label: "light", fn: (v) => 0.95 - 0.85 * v, start: 0.6 });
for (const [k, pn] of [["flame5", "5-channel flame sensor"], ["ky026", "KY-026 flame"], ["flame_ir", "Flame sensor (IR 760–1100 nm)"]] as const)
  ana({ kind: k, pn, g: "light", el: "lens", pins: k === "flame5" ? ["GND", "VCC", "A1", "A2", "A3", "A4", "A5"] : LM393, pin: k === "flame5" ? "A3" : "AO", dpin: k === "flame5" ? undefined : "DO", price: k === "flame5" ? 3 : 0.8, what: "flame", label: "flame", fn: (v) => 0.95 - 0.85 * v, w: k === "flame5" ? 40 : undefined });

// ─── Magnetic ──────────────────────────────────────────────────────────────
for (const [k, pn, sp, low] of [["a3144", "A3144 Hall switch", "south pole, open drain", true], ["us1881", "US1881 Hall latch", "latches: N on, S off", true], ["ky003", "KY-003 Hall", "with LED", true], ["ah3503_d", "OH137 Hall", "unipolar", true], ["tle4905", "TLE4905L", "automotive, 3.8–24 V", true]] as const)
  dig({ kind: k, pn, g: "magnetic", el: "chip", pcb: C.black, price: 0.5, what: "hall", spec: sp, low, label: "magnet" });
for (const [k, pn] of [["ss49e", "SS49E linear Hall"], ["ky024", "KY-024 linear Hall"], ["drv5053", "DRV5053 analog Hall"]] as const)
  ana({ kind: k, pn, g: "magnetic", el: "chip", pcb: C.black, pins: k === "ky024" ? LM393 : KY, pin: k === "ky024" ? "AO" : "S", dpin: k === "ky024" ? "DO" : undefined, price: 0.8, what: "hallA", spec: "2.5 V with no magnet", label: "field", fn: (v) => 0.5 + 0.38 * (v * 2 - 1), start: 0.5 });
for (const [k, pn, sp] of [["ky021", "KY-021 reed", "with resistor"], ["reed_nc", "Reed switch (glass)", "10 W"], ["mc38", "MC-38 door sensor", "wired, NC"]] as const)
  dig({ kind: k, pn, g: "magnetic", el: k === "mc38" ? "box" : "pipe", pcb: k === "mc38" ? C.white : C.black, pins: k === "ky021" ? KY : ["1", "2"], price: k === "mc38" ? 1.5 : 0.5, what: "reed", spec: sp, low: true, label: "magnet" });
for (const [k, pn, addr, sp, price] of [["hmc5883l", "HMC5883L (GY-273)", 0x1e, "3-axis compass", 3], ["qmc5883l", "QMC5883L", 0x0d, "3-axis compass (common clone)", 2], ["lis3mdl", "LIS3MDL", 0x1c, "3-axis magnetometer", 7], ["mmc5603", "MMC5603", 0x30, "3-axis magnetometer", 8], ["as5600", "AS5600 magnetic encoder", 0x36, "12-bit angle of a magnet", 2], ["tlv493d", "TLV493D 3D Hall", 0x5e, "3D magnetic field", 6]] as const)
  i2c({ kind: k, pn, g: "magnetic", el: "chip", pcb: C.blue, price, what: k === "as5600" ? "encoder" : "compass", spec: sp, addr });

// ─── Motion and tilt (IMU) ─────────────────────────────────────────────────
for (const [k, pn] of [["mpu6050", "MPU-6050 (GY-521)"], ["mpu6050_gy", "GY-6500 / MPU-6500"]] as const)
  i2c({ kind: k, pn, g: "motion", el: "chip", pcb: C.blue, pins: ["VCC", "GND", "SCL", "SDA", "XDA", "XCL", "AD0", "INT"], price: 2, what: "imu", spec: "6 axes", addr: 0x68, model: "mpu6050", s1: { label: "tiltX", scale: 180, unit: "°", min: -90, start: 0.5 }, s2: { label: "tiltY", scale: 180, unit: "°", min: -90, start: 0.5 } });
for (const [k, pn, addr, sp, price] of [["mpu9250", "MPU-9250", 0x68, "9 axes", 7], ["icm20948", "ICM-20948", 0x69, "9 axes", 12], ["bno055", "BNO055", 0x28, "9 axes with fusion: gives angles", 25], ["bno085", "BNO085", 0x4a, "9 axes, AR/VR grade", 25], ["lsm6ds3", "LSM6DS3", 0x6a, "6 axes, step counter", 5], ["lsm9ds1", "LSM9DS1", 0x6b, "9 axes", 15], ["adxl345", "ADXL345 (GY-291)", 0x53, "3-axis ±16 g, tap", 2], ["lis3dh", "LIS3DH", 0x18, "3-axis, low power", 5], ["mma8452", "MMA8452Q", 0x1d, "3-axis ±8 g", 6], ["bmi160", "BMI160", 0x69, "6 axes, low power", 4], ["l3g4200d", "L3G4200D gyro", 0x69, "3-axis gyroscope", 5], ["gy87", "GY-87 10DOF", 0x68, "MPU6050 + compass + BMP180", 8]] as const)
  i2c({ kind: k, pn, g: "motion", el: "chip", pcb: k === "bno055" ? C.black : C.blue, price, what: "imu", spec: sp, addr });
for (const [k, pn] of [["adxl335", "ADXL335 (GY-61)"], ["mma7361", "MMA7361"]] as const)
  ana({ kind: k, pn, g: "motion", el: "chip", pcb: C.purple, pins: ["VCC", "X", "Y", "Z", "GND"], pin: "X", price: 4, what: "accelA", spec: "±3 g, 1.65 V at 0 g", label: "tiltX", unit: "°", scale: 180, min: -90, start: 0.5, fn: (v) => (1.65 + 0.33 * Math.sin((v - 0.5) * Math.PI)) / 5 });
for (const [k, pn, sp] of [["sw520d", "SW-520D tilt switch", "ball"], ["ky020", "KY-020 tilt", "ball, with resistor"], ["ky017", "KY-017 mercury tilt", "mercury (old style)"]] as const)
  dig({ kind: k, pn, g: "motion", el: "pipe", pcb: C.black, price: 0.4, what: "tiltSw", spec: sp, label: "tilt" });
for (const [k, pn, sp] of [["sw420", "SW-420 vibration", "LM393, adjustable"], ["sw18010p", "SW-18010P vibration", "spring"], ["ky002", "KY-002 shock", "spring"], ["801s", "801S vibration", "analog + digital"]] as const)
  dig({ kind: k, pn, g: "motion", el: "pipe", pins: k === "801s" ? LM393 : k === "sw420" ? ["DO", "GND", "VCC"] : KY, pin: k === "801s" || k === "sw420" ? "DO" : "S", price: 0.6, what: "vib", spec: sp, ctl: "hold", label: "shake" });
for (const [k, pn, sp] of [["ky040", "KY-040 rotary encoder", "20 clicks a turn, push button"], ["ec11", "EC11 encoder", "bare part"], ["opt_enc", "Optical encoder 600 P/R", "AB quadrature"]] as const)
  wiring({ kind: k, pn, g: "motion", el: "knob", pcb: C.black, pins: ["CLK", "DT", "SW", "+", "GND"], price: k === "opt_enc" ? 12 : 1, what: "encoder", spec: sp, shelf: k === "ky040" || k === "ec11" ? "modules" : "sensors" });

// ─── Pressure and weather ──────────────────────────────────────────────────
for (const [k, pn] of [["bme280", "BME280 (GY-BME280)"], ["bme280_3v", "BME280 3.3 V"]] as const)
  i2c({ kind: k, pn, g: "pressure", el: "chip", pcb: C.purple, pins: ["VIN", "GND", "SCL", "SDA"], price: 4, what: "bme", spec: "−40–85 °C, 0–100 %, 300–1100 hPa", addr: 0x76, model: "bme280", s1: { label: "temp", scale: 60, unit: "°C", min: -10, start: 0.58 }, s2: { label: "hum", scale: 100, unit: "%", start: 0.5 } });
for (const [k, pn, addr, sp, price] of [["bmp180", "BMP180 (GY-68)", 0x77, "300–1100 hPa", 2], ["bmp388", "BMP388", 0x77, "drones: ±8 cm", 8], ["bmp390", "BMP390", 0x77, "±3 cm", 9], ["ms5611", "MS5611 (GY-63)", 0x77, "10 cm resolution", 7], ["dps310", "DPS310", 0x77, "±2 cm", 7], ["lps22hb", "LPS22HB", 0x5c, "260–1260 hPa", 6], ["ms5837", "MS5837-30BA", 0x76, "water depth to 300 m", 70], ["mprls", "MPRLS 0–25 PSI", 0x18, "gauge pressure", 15], ["xgzp6847", "XGZP6847 I2C", 0x6d, "air pressure in a tube", 8]] as const)
  i2c({ kind: k, pn, g: "pressure", el: k === "ms5837" ? "probe" : "chip", pcb: C.purple, price, what: "baro", spec: sp, addr });
for (const [k, pn, mpa] of [["press_05", "Pressure transducer 0.5 MPa", 0.5], ["press_12", "Pressure transducer 1.2 MPa", 1.2]] as const)
  ana({ kind: k, pn, g: "pressure", el: "probe", pcb: C.black, w: 22, d: 40, pins: ["5V", "GND", "OUT"], pin: "OUT", price: 12, what: "pressA", spec: `0–${mpa} MPa, water or air`, label: "pressure", fn: (v) => (0.5 + 4 * v) / 5 });
wiring({ kind: "hx710b", pn: "HX710B air pressure", g: "pressure", el: "pipe", pcb: C.blue, pins: ["VCC", "OUT", "SCK", "GND"], price: 2, what: "pressA", spec: "0–40 kPa, blood-pressure kits" });

// ─── Soil and water ────────────────────────────────────────────────────────
for (const [k, pn] of [["fc28", "FC-28 soil"], ["yl69", "YL-69 soil"], ["hl69", "HL-69 soil"]] as const)
  ana({ kind: k, pn, g: "soil", el: "fork", pcb: C.black, w: 20, d: 60, pins: LM393, dpin: "DO", at: 0.4, price: 0.8, what: "soilR", spec: "dry ≈ 1000, wet ≈ 300", label: "wet", fn: (v) => 0.98 - 0.68 * v, start: 0.3 });
for (const [k, pn] of [["soil_cap12", "Capacitive soil v1.2"], ["soil_cap20", "Capacitive soil v2.0"], ["soil_cap_ws", "Capacitive soil (waterproof)"]] as const)
  ana({ kind: k, pn, g: "soil", el: "fork", pcb: C.black, w: 22, d: 98, pins: ["GND", "VCC", "AOUT"], pin: "AOUT", price: 1.5, what: "soilC", spec: "dry ≈ 600, in water ≈ 260", label: "wet", fn: (v) => (2.9 - 1.6 * v) / 5, start: 0.3 });
ana({ kind: "waterlvl", pn: "Water level (red)", g: "soil", el: "plate", pcb: C.red, w: 20, d: 62, pins: ["S", "VCC", "GND"], price: 0.6, what: "water", label: "water", fn: (v) => 0.02 + 0.68 * v });
ana({ kind: "waterlvl_xkc", pn: "XKC-Y25 non-contact level", g: "soil", el: "box", pcb: C.black, pins: ["VCC", "OUT", "GND", "MODE"], pin: "OUT", price: 5, what: "water", spec: "through the tank wall", label: "water", fn: (v) => (v > 0.5 ? 1 : 0) });
for (const [k, pn] of [["rain_fc37", "FC-37 rain"], ["rain_yl83", "YL-83 rain"], ["rain_mh", "MH-RD rain"]] as const)
  ana({ kind: k, pn, g: "soil", el: "plate", pcb: C.black, w: 40, d: 46, pins: LM393, dpin: "DO", at: 0.3, price: 0.8, what: "rain", label: "rain", fn: (v) => 0.98 - 0.8 * v });
for (const [k, pn, sp] of [["float_v", "Float switch (vertical)", "plastic, 10 W"], ["float_h", "Float switch (side mount)", "tank wall"], ["water_leak", "Water leak sensor", "on the floor"]] as const)
  dig({ kind: k, pn, g: "soil", el: k === "water_leak" ? "plate" : "probe", pcb: C.white, pins: ["1", "2"], pin: "1", price: 2, what: k === "water_leak" ? "water" : "float", spec: sp, low: true, label: "waterOn" });
ana({ kind: "ph4502c", pn: "PH-4502C pH", g: "soil", el: "probe", pcb: C.blue, w: 42, d: 32, pins: ["TO", "DO", "PO", "GND", "GND2", "VCC"], pin: "PO", price: 18, what: "ph", spec: "pH 0–14, 2.5 V at pH 7", label: "ph", unit: "", scale: 14, start: 0.5, fn: (v) => (2.5 + (7 - v * 14) * 0.18) / 5 });
ana({ kind: "ph_dfr", pn: "Gravity analog pH", g: "soil", el: "probe", pcb: C.blue, pins: ["+", "-", "A"], pin: "A", price: 30, what: "ph", spec: "pH 0–14", label: "ph", unit: "", scale: 14, start: 0.5, fn: (v) => (1.5 + (7 - v * 14) * 0.18) / 5 });
ana({ kind: "tds", pn: "TDS meter (Gravity)", g: "soil", el: "probe", pcb: C.blue, pins: ["+", "-", "A"], pin: "A", price: 10, what: "tds", spec: "0–1000 ppm, 0–2.3 V", label: "tds", unit: "ppm", scale: 1000, fn: (v) => (2.3 * v) / 5 });
ana({ kind: "turbidity", pn: "Turbidity sensor (SEN0189)", g: "soil", el: "probe", pcb: C.blue, pins: ["VCC", "GND", "OUT"], pin: "OUT", price: 9, what: "turb", spec: "4.2 V clear, 2.5 V muddy", label: "turb", fn: (v) => (4.2 - 1.7 * v) / 5 });
for (const [k, pn, sp] of [["yfs201", "YF-S201 flow", "1/2\", 1–30 L/min, 450 pulses/L"], ["yfs401", "YF-S401 flow", "small, 0.3–6 L/min"], ["yfb5", "YF-B5 flow", "brass, 1–25 L/min"]] as const)
  wiring({ kind: k, pn, g: "soil", el: "pipe", pcb: C.black, w: 30, d: 30, pins: ["RED", "BLK", "YEL"], price: 4, what: "flow", spec: sp });
wiring({ kind: "ds18b20_ws", pn: "DS18B20 waterproof probe", g: "temp", el: "probe", pcb: C.black, w: 14, d: 44, pins: ["VCC", "DATA", "GND"], price: 2, what: "onewire", spec: "−55–125 °C, ±0.5 °C, 1 m cable" });

// ─── Sound ─────────────────────────────────────────────────────────────────
for (const [k, pn, sp] of [["max4466", "MAX4466 mic", "adjustable gain"], ["max9814", "MAX9814 mic", "auto gain"], ["ky037", "KY-037 big mic", "LM393"], ["ky038", "KY-038 small mic", "LM393"], ["lm386mic", "LM386 sound sensor", "amplified"], ["sparkfun_sound", "Sound detector (envelope)", "envelope + gate"]] as const) {
  const lm = k === "ky037" || k === "ky038";
  ana({ kind: k, pn, g: "sound", el: "mic", pcb: lm ? C.blue : C.purple, pins: lm ? LM393 : ["VCC", "GND", "OUT"], pin: lm ? "AO" : "OUT", dpin: lm ? "DO" : undefined, price: lm ? 0.7 : 2.5, what: lm ? "micD" : "mic", spec: sp, label: "sound", fn: (v) => 0.5 + 0.45 * v, start: 0.1 });
}
dig({ kind: "clap_sw", pn: "Clap switch sensor", g: "sound", el: "mic", pins: ["VCC", "GND", "OUT"], pin: "OUT", price: 1, what: "micD", ctl: "hold", label: "clap" });
for (const [k, pn, sp] of [["inmp441", "INMP441 I2S mic", "24-bit"], ["sph0645", "SPH0645 I2S mic", "24-bit"]] as const)
  wiring({ kind: k, pn, g: "sound", el: "mic", pcb: C.purple, pins: ["VDD", "GND", "SD", "WS", "SCK", "L/R"], price: 3, what: "micI2s", spec: sp });
wiring({ kind: "voicerec3", pn: "Voice Recognition v3", g: "sound", el: "mic", pcb: C.blue, w: 32, d: 30, pins: ["5V", "TXD", "RXD", "GND"], price: 20, what: "voice", spec: "80 commands, UART" });
wiring({ kind: "ld3320", pn: "LD3320 voice", g: "sound", el: "mic", pcb: C.blue, w: 40, d: 40, pins: ["VCC", "GND", "MISO", "MOSI", "SCK", "NSS", "RST", "IRQ"], price: 8, what: "voice", spec: "SPI" });

// ─── Temperature and humidity ──────────────────────────────────────────────
for (const [k, pn, addr] of [["sht31", "SHT31-D", 0x44], ["sht30", "SHT30", 0x44], ["sht35", "SHT35", 0x44]] as const)
  i2c({ kind: k, pn, g: "temp", el: "chip", pcb: C.purple, price: k === "sht35" ? 12 : 5, what: "tempI2c", spec: "±0.3 °C, ±2 %", addr, model: "sht31", s1: { label: "temp", scale: 60, unit: "°C", min: -10, start: 0.58 }, s2: { label: "hum", scale: 100, unit: "%", start: 0.5 } });
for (const [k, pn] of [["aht20", "AHT20"], ["aht10", "AHT10"], ["aht21", "AHT21"]] as const)
  i2c({ kind: k, pn, g: "temp", el: "chip", pcb: C.purple, price: 1.5, what: "tempI2c", spec: "±0.3 °C, ±2 %", addr: 0x38, model: "aht", s1: { label: "temp", scale: 60, unit: "°C", min: -10, start: 0.58 }, s2: { label: "hum", scale: 100, unit: "%", start: 0.5 } });
for (const [k, pn, addr, sp, price] of [["sht40", "SHT40", 0x44, "±0.2 °C", 6], ["sht45", "SHT45", 0x44, "±0.1 °C", 12], ["htu21d", "HTU21D (GY-21)", 0x40, "±0.3 °C", 3], ["si7021", "Si7021", 0x40, "±0.4 °C", 3], ["hdc1080", "HDC1080", 0x40, "±0.2 °C", 3], ["am2320", "AM2320", 0x5c, "I2C version of DHT", 3], ["mcp9808", "MCP9808", 0x18, "±0.25 °C, no humidity", 5], ["tmp102", "TMP102", 0x48, "±0.5 °C, tiny", 5], ["lm75", "LM75", 0x48, "±2 °C", 1], ["tmp117", "TMP117", 0x48, "±0.1 °C, medical", 12], ["aht20bmp280", "AHT20 + BMP280 board", 0x38, "temperature, humidity, pressure", 3]] as const)
  i2c({ kind: k, pn, g: "temp", el: "chip", pcb: C.purple, price, what: "tempI2c", spec: sp, addr });
for (const [k, pn] of [["mlx90614", "MLX90614 (GY-906)"], ["mlx90614_dcc", "MLX90614-DCC (narrow 35°)"]] as const)
  i2c({ kind: k, pn, g: "temp", el: "window", pcb: C.blue, price: k === "mlx90614" ? 9 : 25, what: "irTemp", spec: "−70–380 °C, ±0.5 °C", addr: 0x5a, model: "mlx90614", s1: { label: "objTemp", scale: 150, unit: "°C", min: -20, start: 0.4 }, s2: { label: "airTemp", scale: 60, unit: "°C", min: -10, start: 0.58 } });
i2c({ kind: "mlx90640", pn: "MLX90640 thermal camera", g: "temp", el: "window", pcb: C.black, price: 60, what: "irTemp", spec: "32×24 heat picture", addr: 0x33 });
i2c({ kind: "amg8833", pn: "AMG8833 thermal 8×8", g: "temp", el: "window", pcb: C.black, price: 25, what: "irTemp", spec: "8×8 heat picture, 7 m", addr: 0x69 });
ana({ kind: "lm35", pn: "LM35", g: "temp", el: "chip", pcb: C.black, pins: ["VCC", "OUT", "GND"], pin: "OUT", price: 1, what: "lm35", spec: "0–100 °C", label: "temp", unit: "°C", scale: 100, start: 0.25, fn: (v) => (v * 100 * 0.01) / 5 });
ana({ kind: "lm335", pn: "LM335", g: "temp", el: "chip", pcb: C.black, pins: ["ADJ", "+", "-"], pin: "+", price: 1, what: "lm35", spec: "10 mV/K: 2.98 V at 25 °C", label: "temp", unit: "°C", scale: 100, start: 0.25, fn: (v) => ((v * 100 + 273.15) * 0.01) / 5 });
ana({ kind: "tmp36m", pn: "TMP36 board", g: "temp", el: "chip", pcb: C.purple, pins: ["VCC", "OUT", "GND"], pin: "OUT", price: 1.5, what: "tmp36", spec: "−40–125 °C", label: "temp", unit: "°C", scale: 165, min: -40, start: 0.4, fn: (v) => (0.5 + (v * 165 - 40) * 0.01) / 5 });
ana({ kind: "lmt86", pn: "LMT86", g: "temp", el: "chip", pcb: C.black, pins: ["VCC", "OUT", "GND"], pin: "OUT", price: 1, what: "tmp36", spec: "−10.9 mV/°C, 1.78 V at 25 °C", label: "temp", unit: "°C", scale: 150, min: -50, start: 0.5, fn: (v) => (2.103 - 0.0109 * (v * 150 - 50) - 0.103) / 5 });
for (const [k, pn, r25, beta] of [["ntc10k", "NTC 10k 3950 bead", 10_000, 3950], ["ntc100k", "NTC 100k 3950 (3D printer)", 100_000, 3950], ["ntc10k_ws", "NTC 10k waterproof probe", 10_000, 3435], ["ntc4k7", "NTC 4.7k", 4_700, 3950]] as const)
  vr({ kind: k, pn, g: "temp", el: k === "ntc10k_ws" ? "probe" : "disc", price: 0.3, what: "ntc", spec: `${r25 / 1000} kΩ at 25 °C, B ${beta}`, label: "temp", ohms: (v) => { const t = v * 100 + 273.15; return r25 * Math.exp(beta * (1 / t - 1 / 298.15)); }, w: 10, d: 14 });
for (const [k, pn, sp] of [["max6675", "MAX6675 + K thermocouple", "0–1024 °C, SPI"], ["max31855", "MAX31855", "−200–1350 °C, SPI"], ["max31865", "MAX31865 PT100", "RTD, SPI"]] as const)
  wiring({ kind: k, pn, g: "temp", el: "terminal", pcb: C.purple, pins: ["GND", "VCC", "SCK", "CS", "SO"], price: k === "max31865" ? 12 : 4, what: "thermo", spec: sp });
for (const [k, pn] of [["ds18b20", "DS18B20 (TO-92)"], ["ky001", "KY-001 DS18B20"]] as const)
  wiring({ kind: k, pn, g: "temp", el: "chip", pcb: C.black, pins: ["GND", "DATA", "VCC"], price: 1, what: "onewire", spec: "−55–125 °C" });

// ─── Touch, force and bend ─────────────────────────────────────────────────
for (const [k, pn, sp, pcb] of [["ttp223", "TTP223 touch", "1 pad", C.red], ["ttp223_blue", "TTP223 touch (blue)", "1 pad, toggle jumper", C.blue], ["ky036", "KY-036 metal touch", "touch the wire", C.black]] as const)
  dig({ kind: k, pn, g: "touch", el: "pad", pcb, pins: ["SIG", "VCC", "GND"], pin: "SIG", price: 0.5, what: "touch", spec: sp, ctl: "hold", label: "touch" });
wiring({ kind: "ttp224", pn: "TTP224 4-key touch", g: "touch", el: "keys", pcb: C.red, w: 30, d: 24, pins: ["VCC", "GND", "OUT1", "OUT2", "OUT3", "OUT4"], price: 1.5, what: "touch", spec: "4 pads" });
wiring({ kind: "ttp229", pn: "TTP229 16-key touch", g: "touch", el: "keys", pcb: C.red, w: 56, d: 56, pins: ["VCC", "GND", "SCL", "SDO"], price: 3, what: "touch", spec: "16 pads, 2 wires" });
i2c({ kind: "mpr121", pn: "MPR121", g: "touch", el: "chip", pcb: C.blue, price: 5, what: "touchPad", spec: "12 touch pads", addr: 0x5a });
for (const [k, pn, sp] of [["fsr402", "FSR402", "Ø 13 mm"], ["fsr406", "FSR406", "38 mm square"], ["fsr408", "FSR408 strip", "600 mm strip"], ["rp_c18", "RP-C18.3 film", "18 mm"]] as const)
  vr({ kind: k, pn, g: "touch", el: "disc", price: k === "fsr408" ? 20 : 4, what: "fsr", spec: sp, label: "force", ohms: (v) => (v < 0.02 ? 1e7 : 300 + 100_000 * (1 - v) ** 3), w: 12, d: 44 });
for (const [k, pn, sp] of [["flex22", "Flex sensor 2.2\"", "25–125 kΩ"], ["flex45", "Flex sensor 4.5\"", "10–40 kΩ"]] as const)
  vr({ kind: k, pn, g: "touch", el: "plate", price: k === "flex22" ? 8 : 12, what: "flex", spec: sp, label: "bend", ohms: (v) => (k === "flex22" ? 25_000 + 100_000 * v : 10_000 + 30_000 * v), w: 8, d: 60 });
for (const [k, pn, sp] of [["hx711", "HX711 load cell amp", "24-bit"], ["hx711_5kg", "HX711 + 5 kg load cell", "kitchen scale"], ["hx711_50kg", "HX711 + 4 × 50 kg cells", "bathroom scale"]] as const)
  wiring({ kind: k, pn, g: "touch", el: "chip", pcb: C.green, pins: ["GND", "DT", "SCK", "VCC"], price: k === "hx711" ? 1 : 5, what: "load", spec: sp });
for (const [k, pn, sp] of [["limit_sw", "Limit switch (lever)", "NO + NC"], ["limit_roller", "Limit switch (roller)", "NO + NC"], ["endstop", "3D printer end stop", "with LED"]] as const)
  dig({ kind: k, pn, g: "touch", el: "button", pcb: k === "endstop" ? C.red : C.black, pins: k === "endstop" ? ["S", "VCC", "GND"] : ["C", "NO", "NC"], pin: k === "endstop" ? "S" : "NO", low: k !== "endstop", price: 0.5, what: "limit", spec: sp, ctl: "hold", label: "press" });

// ─── Heart and body ────────────────────────────────────────────────────────
for (const [k, pn, addr] of [["max30102", "MAX30102", 0x57], ["max30100", "MAX30100", 0x57]] as const)
  i2c({ kind: k, pn, g: "body", el: "window", pcb: C.purple, price: 3, what: "spo2", spec: "red + infrared LEDs", addr });
ana({ kind: "pulsesensor", pn: "Pulse sensor (round)", g: "body", el: "disc", pcb: C.green, pins: ["S", "VCC", "GND"], price: 3, what: "pulse", spec: "about 512 with no beat", label: "finger", fn: (v) => 0.5 + 0.1 * v });
ana({ kind: "ky039", pn: "KY-039 finger heartbeat", g: "body", el: "irpair", pcb: C.black, pins: ["S", "VCC", "GND"], price: 0.8, what: "pulse", label: "finger", fn: (v) => 0.5 + 0.1 * v });
ana({ kind: "myoware", pn: "MyoWare muscle sensor", g: "body", el: "pad", pcb: C.red, pins: ["+", "-", "SIG"], pin: "SIG", price: 38, what: "emg", label: "heart", fn: (v) => 0.02 + 0.8 * v });
ana({ kind: "emg_grove", pn: "EMG muscle sensor (3 pads)", g: "body", el: "pad", pcb: C.black, pins: ["VCC", "GND", "SIG"], pin: "SIG", price: 12, what: "emg", label: "heart", fn: (v) => 0.3 + 0.5 * v });
wiring({ kind: "ad8232", pn: "AD8232 heart (ECG)", g: "body", el: "chip", pcb: C.red, w: 28, d: 36, pins: ["GND", "3.3V", "OUTPUT", "LO-", "LO+", "SDN"], price: 6, what: "ecg" });
ana({ kind: "gsr", pn: "GSR skin sensor", g: "body", el: "pad", pcb: C.blue, pins: ["VCC", "GND", "SIG"], pin: "SIG", price: 6, what: "gsr", label: "heart", fn: (v) => 0.6 - 0.4 * v });
for (const [k, pn, sp] of [["as608", "AS608 fingerprint", "162 fingers"], ["r307", "R307 fingerprint", "1000 fingers"], ["r503", "R503 round fingerprint", "ring LED"]] as const)
  wiring({ kind: k, pn, g: "body", el: "window", pcb: C.black, w: 28, d: 28, pins: ["VCC", "GND", "TX", "RX"], price: 12, what: "finger", spec: sp });

// ─── Modules (things that are not sensors) ─────────────────────────────────
const MW: Record<string, T3> = {
  bt: ["Bluetooth serial: talk to a phone app over Serial", "Bluetooth série : parle avec une appli de téléphone par Serial", "Bluetooth ya serial: ongea na programu ya simu kupitia Serial"],
  ble: ["Bluetooth Low Energy (BLE) radio", "Radio Bluetooth Low Energy (BLE)", "Redio ya Bluetooth Low Energy (BLE)"],
  wifi: ["Wi-Fi radio: put the Arduino on the internet", "Radio Wi-Fi : met l'Arduino sur internet", "Redio ya Wi-Fi: weka Arduino kwenye intaneti"],
  radio: ["Radio link between two boards", "Liaison radio entre deux cartes", "Kiungo cha redio kati ya bodi mbili"],
  lora: ["Long-range radio (LoRa): kilometres, few words", "Radio longue portée (LoRa) : des kilomètres, peu de données", "Redio ya masafa marefu (LoRa): kilomita, maneno machache"],
  rfid: ["Reads RFID cards and key tags", "Lit les cartes et badges RFID", "Husoma kadi na vibandiko vya RFID"],
  gps: ["GPS: where on Earth it is, and the time (UART)", "GPS : sa position sur Terre et l'heure (UART)", "GPS: iko wapi duniani, na saa (UART)"],
  gsm: ["Mobile network: SMS and calls with a SIM card", "Réseau mobile : SMS et appels avec une carte SIM", "Mtandao wa simu: SMS na simu kwa kadi ya SIM"],
  ir: ["Infrared remote control receiver or sender", "Récepteur ou émetteur de télécommande infrarouge", "Kipokezi au kitumaji cha rimoti ya infrared"],
  eth: ["Wired network (Ethernet)", "Réseau filaire (Ethernet)", "Mtandao wa waya (Ethernet)"],
  can: ["CAN bus, the network inside cars", "Bus CAN, le réseau des voitures", "Basi ya CAN, mtandao ndani ya magari"],
  rs485: ["RS-485: long wires between machines", "RS-485 : longs fils entre machines", "RS-485: nyaya ndefu kati ya mashine"],
  usb: ["USB to serial adapter (program boards without USB)", "Adaptateur USB-série (programme les cartes sans USB)", "Adapta ya USB kwa serial (panga bodi zisizo na USB)"],
  rtc: ["Real-time clock with a coin battery: keeps the date and time", "Horloge temps réel avec pile bouton : garde la date et l'heure", "Saa halisi yenye betri ndogo: huhifadhi tarehe na saa"],
  sd: ["Memory card: save data to files", "Carte mémoire : enregistre des données dans des fichiers", "Kadi ya kumbukumbu: hifadhi data kwenye faili"],
  eeprom: ["Small memory chip that keeps data without power", "Petite mémoire qui garde les données sans courant", "Chipu ndogo ya kumbukumbu inayohifadhi data bila umeme"],
  buck: ["Step-down converter: lowers a battery's voltage", "Convertisseur abaisseur : baisse la tension d'une batterie", "Kibadilishaji cha kushusha: hushusha volti ya betri"],
  boost: ["Step-up converter: raises a low voltage", "Convertisseur élévateur : monte une tension basse", "Kibadilishaji cha kupandisha: hupandisha volti ndogo"],
  charger: ["Charges a lithium battery from USB", "Charge une batterie lithium par USB", "Huchaji betri ya lithiamu kutoka USB"],
  bms: ["Protects a lithium battery pack", "Protège un pack de batteries lithium", "Hulinda kifurushi cha betri za lithiamu"],
  reg: ["Fixed voltage regulator board", "Carte régulateur de tension fixe", "Bodi ya kidhibiti volti"],
  solar: ["Solar panel charge controller", "Contrôleur de charge solaire", "Kidhibiti chaji ya sola"],
  mp3: ["MP3 player: plays sound files from a card", "Lecteur MP3 : joue des fichiers son d'une carte", "Kicheza MP3: hucheza faili za sauti kutoka kadi"],
  amp: ["Audio amplifier for a speaker", "Amplificateur audio pour haut-parleur", "Amplifaya ya sauti kwa spika"],
  rec: ["Records and plays back a short sound", "Enregistre et rejoue un court son", "Hurekodi na kucheza sauti fupi"],
  tts: ["Speaks text out loud", "Lit le texte à voix haute", "Husoma maandishi kwa sauti"],
  level: ["Level shifter: joins 5 V and 3.3 V parts safely", "Convertisseur de niveau : relie 5 V et 3,3 V sans danger", "Kibadilishaji kiwango: huunganisha 5 V na 3.3 V kwa usalama"],
  io: ["More input/output pins over I2C", "Plus de broches d'entrée/sortie en I2C", "Pini zaidi za kuingiza/kutoa kwa I2C"],
  adc: ["Extra analog inputs with more precision", "Entrées analogiques en plus, plus précises", "Pembejeo za analogi za ziada, zenye usahihi zaidi"],
  dac: ["Makes a real analog voltage (DAC)", "Fabrique une vraie tension analogique (DAC)", "Hutengeneza volti halisi ya analogi (DAC)"],
  pwm: ["16 servo/PWM outputs over two wires (I2C)", "16 sorties servo/PWM sur deux fils (I2C)", "Matokeo 16 ya servo/PWM kwa waya mbili (I2C)"],
  mux: ["Multiplexer: one pin reads many", "Multiplexeur : une broche en lit plusieurs", "Multiplexer: pini moja husoma nyingi"],
  i2cmux: ["I2C multiplexer: several parts with the same address", "Multiplexeur I2C : plusieurs pièces de même adresse", "Multiplexer ya I2C: vipande kadhaa vya anwani moja"],
  relay: ["Relay board: the Arduino switches lamps, pumps or motors", "Carte relais : l'Arduino commute lampes, pompes ou moteurs", "Bodi ya releji: Arduino huwasha taa, pampu au mota"],
  ssr: ["Solid-state relay: silent, no moving contact", "Relais statique : silencieux, sans contact mobile", "Releji ya hali-imara: kimya, hakuna mguso unaosogea"],
  mosfet: ["MOSFET switch board: drives LED strips, pumps and motors with PWM", "Carte MOSFET : pilote rubans LED, pompes et moteurs en PWM", "Bodi ya swichi ya MOSFET: huendesha LED, pampu na mota kwa PWM"],
  motor: ["Motor driver board", "Carte de pilotage de moteur", "Bodi ya kuendesha mota"],
  stepdrv: ["Stepper motor driver (STEP and DIR pins)", "Driver de moteur pas à pas (broches STEP et DIR)", "Kiendeshaji cha mota ya hatua (pini STEP na DIR)"],
  led: ["LED driver chip", "Puce de pilotage de LED", "Chipu ya kuendesha LED"],
  keys: ["Keys and buttons on a board", "Touches et boutons sur une carte", "Vitufe kwenye bodi"],
  joy: ["Joystick or thumb control", "Joystick ou manette au pouce", "Joystick au kidhibiti cha kidole"],
  isolator: ["Optocoupler board: keeps two circuits apart", "Carte optocoupleur : sépare deux circuits", "Bodi ya optocoupler: hutenganisha saketi mbili"],
};
function mod(kind: string, pn: string, g: ModGroup, what: string, el: BoardEl, pins: string[], price: number, spec = "", pcb = C.blue, w?: number, d?: number, addr?: number) {
  WHAT[`m_${what}`] ??= MW[what];
  if (addr !== undefined) i2c({ kind, pn, g, el, pins, price, what: `m_${what}`, spec, pcb, w, d, addr, shelf: "modules" });
  else wiring({ kind, pn, g, el, pins, price, what: `m_${what}`, spec, pcb, w, d, shelf: "modules" });
}
const UART = ["VCC", "GND", "TX", "RX"];
const SPI6 = ["VCC", "GND", "SCK", "MISO", "MOSI", "CS"];
// Wireless and communication.
mod("hc05", "HC-05 Bluetooth", "wireless", "bt", "antenna", ["EN", "VCC", "GND", "TXD", "RXD", "STATE"], 4, "master/slave, 9600 baud", C.blue, 16, 38);
mod("hc06", "HC-06 Bluetooth", "wireless", "bt", "antenna", ["VCC", "GND", "TXD", "RXD"], 3.5, "slave only", C.blue, 16, 38);
mod("hm10", "HM-10 BLE", "wireless", "ble", "antenna", ["VCC", "GND", "TXD", "RXD", "STATE", "BRK"], 4, "BLE 4.0, iPhone too", C.blue, 16, 38);
mod("jdy31", "JDY-31 Bluetooth", "wireless", "bt", "antenna", ["VCC", "GND", "TXD", "RXD", "STATE", "EN"], 2, "SPP", C.blue, 16, 36);
mod("esp01", "ESP-01 (ESP8266)", "wireless", "wifi", "antenna", ["GND", "IO2", "IO0", "RX", "TX", "EN", "RST", "3V3"], 3, "AT commands, 3.3 V only!", C.black, 16, 25);
mod("esp01_adapter", "ESP-01 adapter (5 V)", "wireless", "wifi", "antenna", ["GND", "VCC", "RX", "TX"], 1.5, "with 3.3 V regulator", C.black, 22, 30);
mod("nrf24l01", "nRF24L01+", "wireless", "radio", "antenna", ["GND", "VCC", "CE", "CSN", "SCK", "MOSI", "MISO", "IRQ"], 1.5, "2.4 GHz, 100 m, SPI, 3.3 V", C.green, 16, 30);
mod("nrf24l01pa", "nRF24L01+ PA/LNA", "wireless", "radio", "antenna", ["GND", "VCC", "CE", "CSN", "SCK", "MOSI", "MISO", "IRQ"], 4, "with antenna, 1 km", C.black, 16, 48);
mod("rf433", "433 MHz TX + RX pair", "wireless", "radio", "coil", ["VCC", "DATA", "GND"], 1, "simple remote links, RCSwitch", C.green, 20, 20);
mod("hc12", "HC-12 433 MHz", "wireless", "radio", "antenna", ["VCC", "GND", "RXD", "TXD", "SET"], 5, "1 km, UART", C.blue, 16, 28);
mod("lora_ra02", "Ra-02 LoRa (SX1278)", "wireless", "lora", "antenna", SPI6, 6, "433 MHz, SPI", C.blue, 18, 18);
mod("lora_rfm95", "RFM95W LoRa", "wireless", "lora", "antenna", SPI6, 10, "868/915 MHz, SPI", C.black, 18, 18);
mod("e32_433", "E32-433T LoRa", "wireless", "lora", "antenna", ["M0", "M1", "RXD", "TXD", "AUX", "VCC", "GND"], 9, "UART, 3 km", C.blue, 21, 36);
mod("rc522", "RC522 RFID", "wireless", "rfid", "coil", ["SDA", "SCK", "MOSI", "MISO", "IRQ", "GND", "RST", "3.3V"], 2, "13.56 MHz, SPI, with card and tag", C.blue, 40, 60);
mod("pn532", "PN532 NFC", "wireless", "rfid", "coil", I2C4, 7, "NFC, phones too", C.red, 40, 43, 0x24);
mod("rdm6300", "RDM6300 125 kHz", "wireless", "rfid", "coil", ["TX", "RX", "GND", "5V"], 3, "125 kHz tags, UART", C.green, 38, 20);
mod("neo6m", "NEO-6M GPS", "wireless", "gps", "antenna", UART, 7, "with antenna, 9600 baud", C.blue, 25, 36);
mod("neo8m", "NEO-M8N GPS", "wireless", "gps", "antenna", UART, 15, "GPS + GLONASS", C.blue, 25, 36);
mod("sim800l", "SIM800L GSM", "wireless", "gsm", "antenna", ["NET", "VCC", "RST", "RXD", "TXD", "GND"], 6, "2G, needs 4 V 2 A!", C.red, 25, 23);
mod("sim7600", "SIM7600 4G", "wireless", "gsm", "antenna", ["VCC", "GND", "TXD", "RXD", "PWR"], 40, "4G LTE + GPS", C.blue, 40, 50);
mod("irrx_vs1838", "VS1838B IR receiver", "wireless", "ir", "lens", ["OUT", "GND", "VCC"], 0.3, "38 kHz", C.black, 10, 12);
mod("irtx_ky005", "KY-005 IR LED", "wireless", "ir", "lens", ["S", "VCC", "GND"], 0.4, "940 nm sender", C.black);
mod("enc28j60", "ENC28J60 Ethernet", "wireless", "eth", "box", SPI6, 4, "10 Mbit, SPI", C.blue, 36, 54);
mod("w5500", "W5500 Ethernet", "wireless", "eth", "box", SPI6, 6, "hardware TCP/IP, SPI", C.blue, 24, 55);
mod("mcp2515", "MCP2515 CAN bus", "wireless", "can", "terminal", ["INT", "SCK", "SI", "SO", "CS", "GND", "VCC"], 3, "SPI", C.blue, 28, 40);
mod("max485", "MAX485 RS-485", "wireless", "rs485", "terminal", ["RO", "RE", "DE", "DI", "VCC", "B", "A", "GND"], 1, "Modbus", C.blue, 14, 44);
mod("ft232rl", "FT232RL USB-serial", "wireless", "usb", "box", ["DTR", "RX", "TX", "VCC", "CTS", "GND"], 4, "3.3/5 V jumper", C.red, 18, 36);
mod("ch340g", "CH340G USB-serial", "wireless", "usb", "box", ["GND", "CTS", "VCC", "TXD", "RXD", "DTR"], 2, "", C.blue, 18, 36);
mod("cp2102", "CP2102 USB-serial", "wireless", "usb", "box", ["DTR", "RXD", "TXD", "5V", "GND", "3V3"], 2.5, "", C.purple, 16, 30);
// Time, memory and storage.
mod("ds3231", "DS3231 RTC", "time", "rtc", "disc", ["32K", "SQW", "SCL", "SDA", "VCC", "GND"], 2, "±2 min a year, with coin cell", C.blue, 22, 38, 0x68);
mod("ds1307", "DS1307 RTC", "time", "rtc", "disc", ["SQ", "DS", "SCL", "SDA", "VCC", "GND", "BAT"], 1.2, "with 32 kHz crystal", C.blue, 26, 28, 0x68);
mod("pcf8563", "PCF8563 RTC", "time", "rtc", "disc", I2C4, 2, "low power", C.blue, 20, 20, 0x51);
mod("ds1302", "DS1302 RTC", "time", "rtc", "disc", ["VCC", "GND", "CLK", "DAT", "RST"], 1, "3-wire (not I2C)", C.blue, 22, 30);
mod("sdcard", "SD card module", "time", "sd", "sd", ["GND", "VCC", "MISO", "MOSI", "SCK", "CS"], 1.2, "full-size SD, SPI, 5 V", C.blue, 42, 52);
mod("microsd", "Micro SD module", "time", "sd", "sd", ["GND", "VCC", "MISO", "MOSI", "SCK", "CS"], 1, "micro SD, SPI, 5 V", C.blue, 24, 42);
mod("at24c256", "AT24C256 EEPROM", "time", "eeprom", "chip", I2C4, 1.2, "32 KB", C.blue, 22, 30, 0x50);
mod("at24c32", "AT24C32 EEPROM", "time", "eeprom", "chip", I2C4, 0.8, "4 KB", C.blue, 20, 22, 0x50);
mod("w25q64", "W25Q64 flash", "time", "eeprom", "chip", SPI6, 1.2, "8 MB, SPI", C.purple, 20, 20);
// Power modules.
mod("lm2596", "LM2596 buck", "power", "buck", "coil", ["IN+", "IN-", "OUT+", "OUT-"], 1.5, "4–40 V in → 1.25–37 V out, 3 A", C.blue, 21, 43);
mod("mp1584", "MP1584 mini buck", "power", "buck", "coil", ["IN+", "IN-", "OUT+", "OUT-"], 1, "4.5–28 V → 0.8–20 V, 3 A", C.green, 17, 22);
mod("xl4015", "XL4015 5 A buck", "power", "buck", "coil", ["IN+", "IN-", "OUT+", "OUT-"], 3, "5 A, current limit", C.blue, 26, 51);
mod("mini360", "Mini-360 buck", "power", "buck", "coil", ["IN+", "IN-", "OUT+", "OUT-"], 0.5, "tiny, 1.8 A", C.green, 11, 17);
mod("mt3608", "MT3608 boost", "power", "boost", "coil", ["VIN+", "VIN-", "VOUT+", "VOUT-"], 0.8, "2–24 V → up to 28 V", C.blue, 17, 37);
mod("xl6009", "XL6009 boost", "power", "boost", "coil", ["IN+", "IN-", "OUT+", "OUT-"], 2, "4 A switch", C.blue, 24, 48);
mod("boost5v", "USB 5 V boost (0.9–5 V in)", "power", "boost", "coil", ["IN+", "IN-"], 1, "AA cell to USB", C.blue, 17, 34);
mod("tp4056", "TP4056 charger", "power", "charger", "chip", ["IN+", "IN-", "B+", "B-", "OUT+", "OUT-"], 0.6, "1 A, with protection", C.blue, 17, 26);
mod("ip5306", "IP5306 power bank board", "power", "charger", "chip", ["B+", "B-", "5V", "GND"], 1.5, "charge + 5 V out", C.black, 25, 30);
mod("bms2s", "2S BMS 10 A", "power", "bms", "chip", ["B-", "BM", "B+", "P-", "P+"], 1.5, "7.4 V pack", C.green, 20, 45);
mod("bms3s", "3S BMS 20 A", "power", "bms", "chip", ["B-", "B1", "B2", "B+", "P-", "P+"], 2.5, "11.1 V pack", C.green, 22, 56);
mod("ams1117", "AMS1117 3.3 V board", "power", "reg", "chip", ["VIN", "GND", "3V3"], 0.5, "800 mA", C.blue, 16, 25);
mod("mb102", "MB102 breadboard power", "power", "reg", "box", ["5V", "3V3", "GND"], 1.5, "5 V and 3.3 V for the rails", C.black, 33, 53);
mod("cn3791", "CN3791 solar charger", "power", "solar", "chip", ["SOLAR+", "SOLAR-", "BAT+", "BAT-"], 4, "MPPT, Li-ion", C.blue, 25, 50);
// Audio and voice.
mod("dfplayer", "DFPlayer Mini", "audio", "mp3", "sd", ["VCC", "RX", "TX", "DAC_R", "DAC_L", "SPK1", "GND", "SPK2"], 2, "micro SD, 3 W speaker, UART", C.blue, 21, 21);
mod("yx5300", "YX5300 MP3", "audio", "mp3", "sd", UART, 3, "headphone jack", C.red, 30, 40);
mod("pam8403", "PAM8403 amp", "audio", "amp", "chip", ["L", "G", "R", "+", "-"], 0.6, "2 × 3 W, 5 V", C.green, 20, 22);
mod("max98357", "MAX98357A I2S amp", "audio", "amp", "chip", ["LRC", "BCLK", "DIN", "GAIN", "SD", "GND", "VIN"], 5, "3 W, I2S", C.purple, 20, 18);
mod("lm386amp", "LM386 amp", "audio", "amp", "knob", ["VCC", "GND", "IN", "GND2"], 1, "0.5 W, volume knob", C.blue, 18, 28);
mod("isd1820", "ISD1820 recorder", "audio", "rec", "mic", ["VCC", "GND", "REC", "PLAYE", "PLAYL", "FT"], 2, "10 seconds", C.red, 40, 38);
mod("syn6288", "SYN6288 text-to-speech", "audio", "tts", "chip", UART, 10, "Chinese/English", C.blue, 30, 40);
// Interface and I/O.
mod("txs0108", "8-ch level shifter", "interface", "level", "chip", ["VA", "VB", "OE", "GND", "A1", "B1"], 1.5, "bidirectional", C.blue, 20, 30);
mod("bss138_4", "4-ch level shifter (BSS138)", "interface", "level", "chip", ["HV", "LV", "GND", "HV1", "LV1", "HV2", "LV2"], 0.6, "I2C safe", C.red, 16, 14);
mod("pcf8574", "PCF8574 I/O expander", "interface", "io", "chip", I2C4, 1, "8 pins", C.blue, 20, 55, 0x20);
mod("mcp23017", "MCP23017 I/O expander", "interface", "io", "chip", I2C4, 2, "16 pins", C.blue, 24, 34, 0x20);
mod("ads1115", "ADS1115 16-bit ADC", "interface", "adc", "chip", ["VDD", "GND", "SCL", "SDA", "ADDR", "ALRT", "A0", "A1", "A2", "A3"], 2.5, "4 channels", C.purple, 28, 18, 0x48);
mod("ads1015", "ADS1015 12-bit ADC", "interface", "adc", "chip", ["VDD", "GND", "SCL", "SDA", "ADDR", "ALRT", "A0", "A1", "A2", "A3"], 3, "4 channels, fast", C.purple, 28, 18, 0x48);
mod("mcp4725", "MCP4725 DAC", "interface", "dac", "chip", ["VCC", "GND", "SCL", "SDA", "OUT"], 2, "12-bit", C.purple, 18, 20, 0x60);
mod("pca9685", "PCA9685 16-servo driver", "interface", "pwm", "chip", ["GND", "OE", "SCL", "SDA", "VCC", "V+"], 3, "16 × 12-bit PWM", C.blue, 62, 25, 0x40);
mod("cd74hc4067", "CD74HC4067 16-ch mux", "interface", "mux", "chip", ["SIG", "S3", "S2", "S1", "S0", "EN", "VCC", "GND"], 1, "analog or digital", C.purple, 40, 18);
mod("tca9548a", "TCA9548A I2C mux", "interface", "i2cmux", "chip", ["VIN", "GND", "SDA", "SCL", "RST", "A0", "A1", "A2"], 3, "8 buses", C.blue, 30, 20, 0x70);
mod("pc817_4", "PC817 4-ch isolator", "interface", "isolator", "chip", ["IN1", "IN2", "IN3", "IN4", "GND"], 1.5, "", C.blue, 34, 30);
// Relays and switches (the 1-channel relay with a click is already on the shelf).
for (const n of [2, 4, 8, 16]) mod(`relay${n}`, `${n}-channel relay board`, "relays", "relay", "box", ["GND", ...Array.from({ length: Math.min(n, 8) }, (_, i) => `IN${i + 1}`), "VCC"], n * 0.9, "5 V coils, opto-isolated, 10 A", C.blue, 26 + n * 11, 50);
mod("relay_ssr2", "2-ch solid-state relay", "relays", "ssr", "box", ["DC+", "DC-", "CH1", "CH2"], 4, "AC loads, 2 A", C.black, 38, 55);
mod("ssr25da", "SSR-25DA", "relays", "ssr", "box", ["3-32V+", "-"], 6, "25 A AC", C.black, 45, 60);
mod("irf520mod", "IRF520 MOSFET module", "relays", "mosfet", "terminal", ["SIG", "VCC", "GND"], 1, "not fully on at 5 V: prefer IRLZ44N", C.red, 25, 33);
mod("d4184", "D4184 MOSFET module", "relays", "mosfet", "terminal", ["PWM", "GND"], 1.5, "logic level, 15 A", C.blue, 20, 33);
mod("aod4184", "Dual MOSFET trigger switch", "relays", "mosfet", "terminal", ["TRIG", "GND"], 1.2, "400 W, PWM", C.blue, 34, 17);
// Motor and LED drivers (the L298N is on the Motors shelf).
for (const [k, pn, sp, pins] of [["l9110s", "L9110S dual H-bridge", "2 small motors, 800 mA", ["B-IA", "B-IB", "GND", "VCC", "A-IA", "A-IB"]], ["tb6612", "TB6612FNG", "2 motors, 1.2 A, efficient", ["PWMA", "AIN2", "AIN1", "STBY", "BIN1", "BIN2", "PWMB", "GND"]], ["drv8833", "DRV8833", "2 motors, 1.5 A", ["IN1", "IN2", "IN3", "IN4", "VCC", "GND"]], ["bts7960", "BTS7960 43 A", "one big motor", ["RPWM", "LPWM", "R_EN", "L_EN", "R_IS", "L_IS", "VCC", "GND"]], ["l293d_shield", "L293D motor shield", "4 DC motors or 2 steppers", ["M1", "M2", "M3", "M4"]], ["mx1508", "MX1508", "2 motors, 1.5 A, cheap", ["IN1", "IN2", "IN3", "IN4"]]] as const)
  mod(k, pn, "drivers", "motor", "chip", [...pins], 2.5, sp, C.red, Math.max(20, pins.length * 3 + 6), 30);
for (const [k, pn, sp] of [["a4988", "A4988 stepper driver", "2 A, 1/16 step"], ["drv8825", "DRV8825 stepper driver", "2.2 A, 1/32 step"], ["tmc2208", "TMC2208 silent stepper driver", "silent, 1/256"], ["tmc2209", "TMC2209 stepper driver", "silent, UART"]] as const)
  mod(k, pn, "drivers", "stepdrv", "chip", ["EN", "MS1", "MS2", "MS3", "RST", "SLP", "STEP", "DIR", "VMOT", "GND", "2B", "2A", "1A", "1B", "VDD", "GND2"], 2, sp, k.startsWith("tmc") ? C.purple : C.green, 16, 20);
mod("cnc_shield", "CNC shield v3", "drivers", "stepdrv", "box", ["X.STEP", "X.DIR", "Y.STEP", "Y.DIR", "Z.STEP", "Z.DIR", "EN"], 4, "4 stepper drivers on an Uno", C.blue, 54, 68);
mod("uln2003", "ULN2003 driver board", "drivers", "stepdrv", "chip", ["IN1", "IN2", "IN3", "IN4", "+", "-"], 1, "for 28BYJ-48", C.green, 22, 32);
mod("tlc5940", "TLC5940 LED driver", "drivers", "led", "chip", ["SIN", "SCLK", "XLAT", "BLANK", "GSCLK", "VCC", "GND"], 4, "16 LEDs, 12-bit", C.blue, 30, 30);
mod("max7219_bare", "MAX7219 board (no display)", "drivers", "led", "chip", ["VCC", "GND", "DIN", "CS", "CLK"], 2, "64 LEDs", C.blue, 30, 32);
// Keys, knobs and controls (the 4×4 keypad, joystick and encoder are on the shelf too).
mod("keypad3x4", "3×4 membrane keypad", "controls", "keys", "keys", ["R1", "R2", "R3", "R4", "C1", "C2", "C3"], 1, "12 keys", C.white, 50, 64);
mod("keypad1x4", "1×4 membrane keypad", "controls", "keys", "keys", ["GND", "K1", "K2", "K3", "K4"], 0.8, "4 keys", C.white, 70, 20);
mod("adkeypad", "AD keypad (5 keys, 1 pin)", "controls", "keys", "keys", ["GND", "VCC", "OUT"], 1.2, "each key a different voltage", C.blue, 40, 20);
mod("ttp_buttons", "4 push buttons board", "controls", "keys", "button", ["GND", "K1", "K2", "K3", "K4"], 0.8, "", C.blue, 30, 20);
mod("ps2joy", "PS2 thumb joystick", "controls", "joy", "knob", ["GND", "+5V", "VRX", "VRY", "SW"], 1, "two pots and a button", C.black, 26, 34);
mod("funduino", "Joystick shield (Funduino)", "controls", "joy", "knob", ["A", "B", "C", "D", "E", "F", "X", "Y"], 5, "joystick + 6 buttons", C.red, 54, 68);
mod("slidepot", "Slide potentiometer 10 kΩ", "controls", "keys", "knob", ["VCC", "OTA", "GND"], 1.5, "60 mm", C.black, 75, 14);
mod("pot_module", "Rotary pot module", "controls", "keys", "knob", ["VCC", "OUT", "GND"], 0.5, "10 kΩ", C.blue, 18, 24);

// ─── Displays and LED strips (wiring checks: they do not draw pixels yet) ──
const DW: Record<string, T3> = {
  lcd: ["Character LCD: letters and numbers on rows", "Écran LCD à caractères : lettres et chiffres sur des lignes", "Skrini ya LCD ya herufi: herufi na nambari kwenye mistari"],
  oled: ["OLED screen: sharp pixels that light themselves, no backlight", "Écran OLED : pixels nets qui s'éclairent eux-mêmes, sans rétroéclairage", "Skrini ya OLED: pikseli kali zinazojiwasha, bila mwanga wa nyuma"],
  tft: ["Colour TFT screen (SPI): pictures and graphs, some with touch", "Écran TFT couleur (SPI) : images et graphiques, certains tactiles", "Skrini ya TFT ya rangi (SPI): picha na grafu, zingine za kugusa"],
  epaper: ["E-paper: keeps its picture with no power, like a book page", "Papier électronique : garde l'image sans courant, comme une page", "Karatasi ya kielektroniki: huhifadhi picha bila umeme, kama ukurasa"],
  seg: ["7-segment display: shows digits (one pin per segment)", "Afficheur 7 segments : affiche des chiffres (une broche par segment)", "Onyesho la sehemu 7: huonyesha tarakimu (pini moja kwa sehemu)"],
  matrix: ["LED matrix: a grid of LEDs for letters and pictures", "Matrice de LED : une grille de LED pour lettres et dessins", "Matriki ya LED: gridi ya LED kwa herufi na picha"],
  strip: ["Addressable RGB LEDs (WS2812): every LED any colour, one data pin (FastLED or Adafruit NeoPixel). Needs 60 mA per LED at full white", "LED RGB adressables (WS2812) : chaque LED de n'importe quelle couleur, une broche de données (FastLED ou NeoPixel). 60 mA par LED en blanc", "LED za RGB zinazoweza kuelekezwa (WS2812): kila LED rangi yoyote, pini moja ya data. 60 mA kwa LED ikiwa nyeupe"],
  bar: ["LED bar graph: 10 LEDs in a row (use a resistor for each)", "Bargraphe à LED : 10 LED en ligne (une résistance chacune)", "Grafu ya LED: LED 10 mfululizo (kipinga kwa kila moja)"],
};
function disp(kind: string, pn: string, what: string, el: BoardEl, pins: string[], price: number, spec: string, pcb: string, w: number, d: number, shelf: "screens" | "lights", addr?: number) {
  WHAT[`d_${what}`] ??= DW[what];
  if (addr !== undefined) i2c({ kind, pn, g: "light", el, pins, price, what: `d_${what}`, spec, pcb, w, d, addr, shelf });
  else wiring({ kind, pn, g: "light", el, pins, price, what: `d_${what}`, spec, pcb, w, d, shelf });
}
const LCDP = ["GND", "VCC", "SDA", "SCL"];
disp("lcd2004_i2c", "LCD 20×4 I2C (blue)", "lcd", "screen", LCDP, 7, "20 characters × 4 rows, address 0x27", C.green, 98, 60, "screens", 0x27);
disp("lcd2004_i2c_y", "LCD 20×4 I2C (yellow-green)", "lcd", "screen", LCDP, 7, "20 × 4, address 0x27", C.green, 98, 60, "screens", 0x27);
disp("lcd1602_green", "LCD 16×2 I2C (yellow-green)", "lcd", "screen", LCDP, 4, "16 × 2, address 0x27", C.green, 80, 36, "screens", 0x27);
disp("lcd1602_par", "LCD 16×2 (no I2C, 16 pins)", "lcd", "screen", ["VSS", "VDD", "V0", "RS", "RW", "E", "D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "A", "K"], 3, "LiquidCrystal, 6 Arduino pins", C.green, 80, 36, "screens");
disp("lcd1602_rgb", "LCD 16×2 RGB backlight", "lcd", "screen", LCDP, 9, "any backlight colour", C.black, 80, 36, "screens", 0x3e);
disp("oled091", "OLED 0.91\" 128×32", "oled", "screen", LCDP, 3, "SSD1306, address 0x3C", C.blue, 38, 12, "screens", 0x3c);
disp("oled13", "OLED 1.3\" 128×64 (SH1106)", "oled", "screen", ["VCC", "GND", "SCL", "SDA"], 5, "SH1106, address 0x3C", C.blue, 36, 34, "screens", 0x3c);
disp("oled096_spi", "OLED 0.96\" SPI (7 pins)", "oled", "screen", ["GND", "VCC", "D0", "D1", "RES", "DC", "CS"], 4, "SSD1306 over SPI", C.blue, 27, 27, "screens");
disp("oled096_yb", "OLED 0.96\" yellow-blue", "oled", "screen", LCDP, 3, "top 16 rows yellow, address 0x3C", C.blue, 27, 27, "screens", 0x3c);
disp("oled15_rgb", "OLED 1.5\" colour (SSD1351)", "oled", "screen", ["GND", "VCC", "DIN", "CLK", "CS", "DC", "RST"], 15, "128×128, 65k colours", C.black, 35, 40, "screens");
disp("nokia5110", "Nokia 5110 LCD", "lcd", "screen", ["RST", "CE", "DC", "DIN", "CLK", "VCC", "BL", "GND"], 3, "84×48 pixels, PCD8544", C.red, 45, 45, "screens");
disp("st7735_18", "TFT 1.8\" ST7735", "tft", "screen", ["VCC", "GND", "CS", "RESET", "A0", "SDA", "SCK", "LED"], 5, "160×128", C.red, 34, 56, "screens");
disp("ili9341_24", "TFT 2.4\" ILI9341", "tft", "screen", ["VCC", "GND", "CS", "RESET", "DC", "MOSI", "SCK", "LED", "MISO"], 9, "320×240", C.red, 44, 72, "screens");
disp("ili9341_28t", "TFT 2.8\" ILI9341 touch", "tft", "screen", ["VCC", "GND", "CS", "RESET", "DC", "MOSI", "SCK", "LED", "MISO", "T_CLK", "T_CS", "T_DIN", "T_DO", "T_IRQ"], 11, "320×240, touch", C.red, 50, 86, "screens");
disp("tft_shield24", "TFT 2.4\" Uno shield", "tft", "screen", ["LCD_RST", "LCD_CS", "LCD_RS", "LCD_WR", "LCD_RD", "GND", "5V"], 9, "plugs on an Uno, touch", C.black, 54, 68, "screens");
disp("st7789_13", "TFT 1.3\" ST7789", "tft", "screen", ["GND", "VCC", "SCL", "SDA", "RES", "DC", "BLK"], 4, "240×240 IPS", C.blue, 28, 40, "screens");
disp("gc9a01", "Round TFT 1.28\" GC9A01", "tft", "screen", ["VCC", "GND", "SCL", "SDA", "DC", "CS", "RST"], 6, "240×240 round", C.blue, 36, 36, "screens");
disp("ili9488_35", "TFT 3.5\" ILI9488", "tft", "screen", ["VCC", "GND", "CS", "RESET", "DC", "MOSI", "SCK", "LED", "MISO"], 15, "480×320", C.red, 56, 98, "screens");
disp("epaper154", "E-paper 1.54\"", "epaper", "screen", ["VCC", "GND", "DIN", "CLK", "CS", "DC", "RST", "BUSY"], 12, "200×200, black and white", C.black, 33, 48, "screens");
disp("epaper29", "E-paper 2.9\"", "epaper", "screen", ["VCC", "GND", "DIN", "CLK", "CS", "DC", "RST", "BUSY"], 18, "296×128", C.black, 89, 38, "screens");
disp("epaper42", "E-paper 4.2\"", "epaper", "screen", ["VCC", "GND", "DIN", "CLK", "CS", "DC", "RST", "BUSY"], 30, "400×300", C.black, 103, 78, "screens");
for (const [k, pn, ca] of [["seg1_cc", "7-segment 1 digit (common cathode)", true], ["seg1_ca", "7-segment 1 digit (common anode)", false], ["seg4_cc", "7-segment 4 digits (common cathode)", true], ["seg4_ca", "7-segment 4 digits (common anode)", false]] as const)
  disp(k, pn, "seg", "screen", k.startsWith("seg4") ? ["E", "D", "DP", "C", "G", "D4", "B", "D3", "D2", "F", "A", "D1"] : ["G", "F", ca ? "COM" : "COM+", "A", "B", "E", "D", "COM2", "C", "DP"], k.startsWith("seg4") ? 1 : 0.4, ca ? "one resistor per segment" : "common pin to 5V", C.black, k.startsWith("seg4") ? 50 : 19, 19, "screens");
disp("tm1637_red", "TM1637 4-digit (red, clock)", "seg", "screen", ["CLK", "DIO", "VCC", "GND"], 1.5, "2 wires", C.blue, 42, 24, "screens");
disp("max7219_8dig", "MAX7219 8-digit 7-segment", "seg", "screen", ["VCC", "GND", "DIN", "CS", "CLK"], 3, "8 digits, 3 wires", C.blue, 82, 15, "screens");
disp("hub75_p4", "HUB75 LED panel 64×32 (P4)", "matrix", "screen", ["R1", "G1", "B1", "GND", "R2", "G2", "B2", "E", "A", "B", "C", "D", "CLK", "LAT", "OE"], 25, "needs 5 V 4 A and an ESP32", C.black, 256, 128, "screens");
disp("matrix16x16", "WS2812 matrix 16×16", "strip", "strip", ["5V", "DIN", "GND"], 22, "256 LEDs: up to 15 A!", C.black, 160, 160, "lights");
disp("matrix8x8_ws", "WS2812 matrix 8×8", "strip", "strip", ["5V", "DIN", "GND"], 8, "64 LEDs", C.black, 65, 65, "lights");
for (const [n, d] of [[8, 32], [12, 37], [16, 44], [24, 66], [60, 158]] as const)
  disp(`ring_${n}`, `NeoPixel ring ${n} LEDs`, "strip", "ring", ["5V", "DIN", "GND", "DOUT"], n * 0.15 + 1, `${n} × WS2812B, Ø${d} mm`, C.black, d, d, "lights");
disp("stick8", "NeoPixel stick 8 LEDs", "strip", "strip", ["5V", "DIN", "GND"], 2, "8 × WS2812B", C.black, 51, 10, "lights");
for (const [k, pn, n] of [["strip_ws2812_30", "WS2812B strip 1 m (30 LEDs)", 30], ["strip_ws2812_60", "WS2812B strip 1 m (60 LEDs)", 60], ["strip_ws2812_144", "WS2812B strip 1 m (144 LEDs)", 144], ["strip_sk6812_rgbw", "SK6812 RGBW strip 1 m (60 LEDs)", 60]] as const)
  disp(k, pn, "strip", "strip", ["5V", "DIN", "GND"], n * 0.1, `${n} LEDs, ${(n * 0.06).toFixed(1)} A at full white`, C.white, 120, 10, "lights");
disp("strip_12v_white", "12 V LED strip (white, 1 m)", "strip", "strip", ["12V", "GND"], 3, "not addressable: dim it with a MOSFET and PWM", C.white, 120, 8, "lights");
disp("bar10_red", "LED bar graph 10 (red)", "bar", "strip", ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "K10", "K9", "K8", "K7", "K6", "K5", "K4", "K3", "K2", "K1"], 1, "20-pin DIP", C.black, 26, 10, "lights");
disp("bar10_rgb", "LED bar graph 10 (4 colours)", "bar", "strip", ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "K10", "K9", "K8", "K7", "K6", "K5", "K4", "K3", "K2", "K1"], 1.2, "green, yellow, red, blue", C.black, 26, 10, "lights");

// ─── Other boards (their chips are not simulated: Emery runs Uno and Nano code) ─
// They sit on the mat with their pins up, so the wiring of a plan can be drawn
// and checked. The pins are the ones projects use most.
const NOT_RUN: T3 = [
  "Its own chip is not simulated (Emery Lab runs Arduino Uno and Nano code), so the code does not run here: use it to plan and check the wiring. Then upload from the Arduino IDE with this board's package.",
  "Sa puce n'est pas simulée (Emery Lab exécute le code de l'Arduino Uno et du Nano) : le code ne tourne pas ici. Sers-t'en pour préparer et vérifier le câblage, puis téléverse depuis l'IDE Arduino avec le paquet de cette carte.",
  "Chipu yake haijaigwa (Emery Lab huendesha msimbo wa Arduino Uno na Nano), kwa hiyo msimbo hauendeshwi hapa: itumie kupanga na kukagua nyaya. Kisha pakia kutoka Arduino IDE na kifurushi cha bodi hii.",
];
WHAT.devboard = ["Development board", "Carte de développement", "Bodi ya uundaji"];
function devBoard(kind: string, pn: string, el: BoardEl, pins: string[], price: number, spec: string, pcb: string, d: number, tags: string, what: T3) {
  WHAT[`b_${kind}`] = what;
  const m = base({ kind, pn, g: "interface", el, pins, price, what: `b_${kind}`, spec, pcb, w: pins.length * 2.54 + 8, d, shelf: "boards", tags: `board carte bodi microcontroller microcontrôleur ${tags}` }, NOT_RUN);
  m.wired = true;
  m.wiringOnly = true;
  out.push(m);
}
const range = (p: string, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `${p}${a + i}`);
devBoard("esp32_devkit", "ESP32 DevKit V1", "antenna", ["VIN", "GND", "3V3", "EN", "D2", "D4", "D5", "D12", "D13", "D14", "D15", "D18", "D19", "D21", "D22", "D23", "D25", "D26", "D27", "D32", "D33", "D34", "D35", "RX0", "TX0"], 7, "Wi-Fi + Bluetooth, 3.3 V pins, 240 MHz", C.black, 28, "esp32 wifi bluetooth iot esp-wroom-32 devkit",
  ["ESP32: a fast board with Wi-Fi and Bluetooth, for internet and phone projects", "ESP32 : une carte rapide avec Wi-Fi et Bluetooth, pour les projets internet et téléphone", "ESP32: bodi ya kasi yenye Wi-Fi na Bluetooth, kwa miradi ya intaneti na simu"]);
devBoard("nodemcu", "NodeMCU (ESP8266)", "antenna", ["VIN", "GND", "3V3", "EN", "RST", "A0", ...range("D", 0, 8), "RX", "TX"], 4, "Wi-Fi, 3.3 V pins, A0 reads 0–3.3 V", C.black, 31, "nodemcu esp8266 esp-12e wifi iot lolin",
  ["NodeMCU (ESP8266): a cheap Wi-Fi board for internet projects", "NodeMCU (ESP8266) : une carte Wi-Fi bon marché pour les projets internet", "NodeMCU (ESP8266): bodi ya Wi-Fi ya bei nafuu kwa miradi ya intaneti"]);
devBoard("pico", "Raspberry Pi Pico", "chip", ["VBUS", "VSYS", "GND", "3V3", ...range("GP", 0, 22), "GP26", "GP27", "GP28"], 4, "RP2040, 3.3 V pins, MicroPython or Arduino", C.green, 21, "raspberry pi pico rp2040 micropython",
  ["Raspberry Pi Pico: a small RP2040 board, coded in MicroPython or Arduino", "Raspberry Pi Pico : une petite carte RP2040, en MicroPython ou Arduino", "Raspberry Pi Pico: bodi ndogo ya RP2040, kwa MicroPython au Arduino"]);
devBoard("mega2560", "Arduino Mega 2560", "chip", ["5V", "3V3", "GND", "VIN", ...range("D", 0, 13), "SDA", "SCL", ...range("A", 0, 15)], 14, "54 digital pins, 16 analog, 4 serial ports", C.teal, 53, "arduino mega 2560 atmega2560 big grande kubwa many pins",
  ["Arduino Mega 2560: the big Arduino, for projects with many pins (3D printers, big robots)", "Arduino Mega 2560 : le grand Arduino, pour les projets avec beaucoup de broches (imprimantes 3D, grands robots)", "Arduino Mega 2560: Arduino kubwa, kwa miradi yenye pini nyingi (printa za 3D, roboti kubwa)"]);
devBoard("esp32_cam", "ESP32-CAM", "lens", ["5V", "GND", "3V3", "U0R", "U0T", "IO0", "IO2", "IO4", "IO12", "IO13", "IO14", "IO15", "IO16"], 7, "camera OV2640, Wi-Fi, microSD", C.black, 40, "esp32 cam camera caméra kamera wifi video vidéo",
  ["ESP32-CAM: a Wi-Fi board with a camera, for a video stream on your phone", "ESP32-CAM : une carte Wi-Fi avec une caméra, pour voir la vidéo sur ton téléphone", "ESP32-CAM: bodi ya Wi-Fi yenye kamera, kuona video kwenye simu yako"]);

export const SENSOR_MODULES: ModuleDef[] = out;
out = [];
