// Motion alarm: the LED lights while the motion sensor sees someone move.
const int SENSOR = 2;
const int LED = 13;
bool wasMoving = false;

void setup() {
  pinMode(SENSOR, INPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  bool moving = digitalRead(SENSOR) == HIGH;
  digitalWrite(LED, moving ? HIGH : LOW);
  if (moving && !wasMoving) Serial.println("Motion!");
  if (!moving && wasMoving) Serial.println("All quiet");
  wasMoving = moving;
  delay(20);
}
