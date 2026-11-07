// Knob servo: turn the knob and the servo arm follows it (0° to 180°).
#include <Servo.h>

Servo arm;
const int KNOB = A0;

void setup() {
  arm.attach(9);         // the servo's orange signal wire on pin 9
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(KNOB);             // 0 … 1023
  int angle = map(raw, 0, 1023, 0, 180);  // 0 … 180 degrees
  arm.write(angle);
  Serial.print("Angle: ");
  Serial.println(angle);
  delay(100);
}
