// Night light: the LED turns on when the room gets dark.
// The light sensor gives a higher number when it is darker.
const int SENSOR = A0;
const int LED = 13;
const int DARK = 600; // above this number, it is dark enough

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int level = analogRead(SENSOR); // 0 (bright) to 1023 (dark)
  Serial.println(level);
  if (level > DARK) {
    digitalWrite(LED, HIGH);
  } else {
    digitalWrite(LED, LOW);
  }
  delay(200);
}
