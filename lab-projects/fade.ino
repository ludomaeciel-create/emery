// Fade: analogWrite() switches pin 9 on and off about 490 times a second.
// The longer it stays on each time (0 … 255), the brighter the LED looks.
const int LED = 9;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  for (int level = 0; level <= 255; level += 15) {
    analogWrite(LED, level);
    Serial.println(level);
    delay(80);
  }
  for (int level = 255; level >= 0; level -= 15) {
    analogWrite(LED, level);
    Serial.println(level);
    delay(80);
  }
}
