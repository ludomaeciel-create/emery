// Distance alarm: the HC-SR04 sends a click of sound and times its echo.
// Sound goes about 1 cm every 29 µs, there and back: distance = time / 58.
// Closer than 20 cm, the buzzer beeps.
const int TRIG = 9;
const int ECHO = 10;
const int BUZZER = 8;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZER, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);       // a 10 µs pulse starts a measurement
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long us = pulseIn(ECHO, HIGH, 30000UL);
  long cm = us / 58;
  Serial.print("Distance: ");
  Serial.print(cm);
  Serial.println(" cm");
  digitalWrite(BUZZER, (cm > 0 && cm < 20) ? HIGH : LOW);
  delay(200);
}
