// Drone motor test stand: a knob sets the throttle of a brushless motor.
// The ESC (the motor's speed controller) listens like a servo: a pulse of
// 1000 µs means stop, 2000 µs means full power, 50 times a second.
// It only starts (arms) if it first hears "stop" for a moment: a safety rule.
#include <Servo.h>

Servo esc;
const int KNOB = A0;

void setup() {
  esc.attach(9, 1000, 2000);   // the ESC's signal wire on pin 9
  esc.writeMicroseconds(1000); // zero throttle, so the ESC arms
  Serial.begin(9600);
  Serial.println("Arming: zero throttle for 3 s...");
  delay(3000);
  // Safety: never start with the knob turned up, or the prop jumps to full power.
  while (analogRead(KNOB) > 30) {
    Serial.println("Turn the knob back to zero to start.");
    delay(500);
  }
  Serial.println("Ready. Turn the knob slowly.");
}

void loop() {
  int knob = analogRead(KNOB);                // 0 to 1023
  int us = map(knob, 0, 1023, 1000, 2000);    // knob -> pulse length
  esc.writeMicroseconds(us);
  Serial.print("throttle: ");
  Serial.print((us - 1000) / 10);
  Serial.println(" %");
  delay(100);
}
