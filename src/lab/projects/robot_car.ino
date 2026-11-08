// Robot car that avoids obstacles: it drives straight on, and when something
// is closer than 25 cm it stops, backs up a little, turns, and goes on.
// The L298N board drives the two wheels: ENA/IN1/IN2 for the left one,
// ENB/IN3/IN4 for the right one. ENA and ENB on ~ pins set the speed.
const int ENA = 5, IN1 = 7, IN2 = 8;   // left wheel
const int ENB = 6, IN3 = 9, IN4 = 10;  // right wheel
const int TRIG = 12, ECHO = 11;        // the distance sensor
const int SPEED = 200;                 // 0 to 255
const int TOO_CLOSE = 25;              // cm

// One wheel: speed from -255 (full backwards) to 255 (full forwards).
void wheel(int en, int a, int b, int speed) {
  digitalWrite(a, speed > 0 ? HIGH : LOW);
  digitalWrite(b, speed < 0 ? HIGH : LOW);
  analogWrite(en, abs(speed));
}

void drive(int left, int right) {
  wheel(ENA, IN1, IN2, left);
  wheel(ENB, IN3, IN4, right);
}

long distanceCm() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long us = pulseIn(ECHO, HIGH, 30000);
  if (us == 0) return 400; // nothing came back
  return us / 58;
}

void setup() {
  for (int pin = 5; pin <= 10; pin++) pinMode(pin, OUTPUT);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  Serial.begin(9600);
  randomSeed(analogRead(A0));
}

void loop() {
  long cm = distanceCm();
  Serial.print("distance: ");
  Serial.println(cm);

  if (cm < TOO_CLOSE) {
    drive(0, 0);                 // stop
    delay(150);
    drive(-SPEED, -SPEED);       // back up
    delay(350);
    if (random(2) == 0) drive(SPEED, -SPEED); // spin right...
    else drive(-SPEED, SPEED);                // ...or left
    delay(400);
  } else {
    drive(SPEED, SPEED);         // straight on
  }
  delay(40);
}
