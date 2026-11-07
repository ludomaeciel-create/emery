// Motor fan: a pin can only give about 20 mA, but a motor needs 300 mA or
// more. So the pin switches a transistor, and the transistor switches the
// motor's current from the 9 V battery.
const int MOTOR = 3;   // to the transistor's base, through a 1 kΩ resistor

void setup() {
  pinMode(MOTOR, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  Serial.println("Fan ON");
  digitalWrite(MOTOR, HIGH);   // a few mA into the base: the transistor turns on
  delay(3000);
  Serial.println("Fan OFF");
  digitalWrite(MOTOR, LOW);
  delay(2000);
}
