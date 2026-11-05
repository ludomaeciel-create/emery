// Blink: the LED on pin 13 turns on for one second, then off for one second.
const int LED = 13;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(LED, HIGH);
  Serial.println("ON");
  delay(1000);
  digitalWrite(LED, LOW);
  Serial.println("OFF");
  delay(1000);
}
