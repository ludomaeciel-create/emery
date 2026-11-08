// Sonar radar: the servo turns the distance sensor from 15° to 165° and back.
// At each step the Arduino measures and prints one line, "angle,distance",
// to the serial monitor. The radar screen reads those lines and draws them.
#include <Servo.h>

const int TRIG = 7;       // sends the sound
const int ECHO = 8;       // HIGH while the sound travels
const int SERVO_PIN = 9;  // the servo's orange wire
Servo turret;

// One measurement in cm (400 = nothing came back).
long measureCm() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); // a 10 µs pulse: "click"
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 30000); // wait 30 ms at most
  if (us == 0) return 400;
  return us / 58;           // 58 µs per cm, there and back
}

// Turn to an angle, measure, and print "angle,distance".
void look(int angle) {
  turret.write(angle);
  delay(30);                // give the servo time to get there
  Serial.print(angle);
  Serial.print(",");
  Serial.println(measureCm());
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  turret.attach(SERVO_PIN);
  Serial.begin(9600);
}

void loop() {
  for (int angle = 15; angle <= 165; angle += 3) look(angle);
  for (int angle = 165; angle >= 15; angle -= 3) look(angle);
}
