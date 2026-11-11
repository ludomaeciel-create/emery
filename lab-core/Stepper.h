// Emery Lab mini core: Stepper, for stepper motors (the 28BYJ-48 with its
// ULN2003 board in most kits). Same use as Arduino's Stepper library:
// Stepper(steps, pin1, pin2, pin3, pin4), setSpeed(rpm), step(n).
// Written for Emery (MIT); not the original library's code.
//
// The four pins are switched in the library's order 1010, 0110, 0101, 1001.
// For a 28BYJ-48 on a ULN2003 board that is why the usual line is
//   Stepper motor(2048, 8, 10, 9, 11);   // IN1, IN3, IN2, IN4
// With the pins in plain order (8, 9, 10, 11) the motor only shakes, as on
// the real thing.
#pragma once
#include "Arduino.h"

class Stepper {
public:
  Stepper(int numberOfSteps, int pin1, int pin2);
  Stepper(int numberOfSteps, int pin1, int pin2, int pin3, int pin4);
  /** Speed in turns per minute (the 28BYJ-48 manages about 15). */
  void setSpeed(long rpm);
  /** Moves `steps` steps (negative: the other way); waits until done. */
  void step(int steps);
  int version() { return 5; }

private:
  void stepMotor(int phase);
  unsigned long stepDelay = 0; // µs between steps
  int numberOfSteps;
  int stepNumber = 0;
  int pinCount;
  int pins[4];
  unsigned long lastStep = 0;
};
