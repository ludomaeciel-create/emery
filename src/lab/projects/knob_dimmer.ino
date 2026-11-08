// Dim an LED with a knob: the knob gives 0 to 1023, analogWrite takes 0 to 255,
// so divide by 4. Turn the knob and the LED follows.
const int KNOB = A0;
const int LED = 9;   // a ~ pin

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int knob = analogRead(KNOB);   // 0 to 1023
  int brightness = knob / 4;     // 0 to 255
  analogWrite(LED, brightness);
  Serial.print("knob: ");
  Serial.print(knob);
  Serial.print("  brightness: ");
  Serial.println(brightness);
  delay(100);
}
