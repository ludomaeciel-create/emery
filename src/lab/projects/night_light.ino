// Night light: the darker the room, the brighter the LED.
// The light sensor's OUT pin goes to A0. The LED is on pin 9 (a ~ pin, so it
// can dim) through a 220 ohm resistor.
const int SENSOR = A0;
const int LED = 9;

// Readings go from 0 (very bright) to 1023 (completely dark).
const int ROOM = 550; // a normal lit room: LED off
const int DARK = 950; // dark: LED at full brightness

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int level = analogRead(SENSOR);
  int glow = map(level, ROOM, DARK, 0, 255); // turn the reading into 0-255
  glow = constrain(glow, 0, 255);            // never below 0 or above 255
  analogWrite(LED, glow);

  Serial.print("light: ");
  Serial.print(level);
  Serial.print("  LED: ");
  Serial.println(glow);
  delay(100);
}
