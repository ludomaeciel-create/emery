// Emery Lab mini core (MIT): Stepper. See Stepper.h.
#include "Stepper.h"

Stepper::Stepper(int steps, int pin1, int pin2) : numberOfSteps(steps), pinCount(2) {
  pins[0] = pin1;
  pins[1] = pin2;
  for (int i = 0; i < 2; i++) pinMode(pins[i], OUTPUT);
}

Stepper::Stepper(int steps, int pin1, int pin2, int pin3, int pin4) : numberOfSteps(steps), pinCount(4) {
  pins[0] = pin1;
  pins[1] = pin2;
  pins[2] = pin3;
  pins[3] = pin4;
  for (int i = 0; i < 4; i++) pinMode(pins[i], OUTPUT);
}

void Stepper::setSpeed(long rpm) {
  if (rpm < 1) rpm = 1;
  stepDelay = 60UL * 1000UL * 1000UL / (unsigned long)numberOfSteps / (unsigned long)rpm;
}

void Stepper::step(int steps) {
  int left = steps < 0 ? -steps : steps;
  bool forward = steps > 0;
  while (left > 0) {
    unsigned long now = micros();
    if (now - lastStep >= stepDelay) {
      lastStep = now;
      if (forward) {
        if (++stepNumber == numberOfSteps) stepNumber = 0;
      } else {
        if (stepNumber == 0) stepNumber = numberOfSteps;
        stepNumber--;
      }
      left--;
      stepMotor(stepNumber % 4);
    }
  }
}

// The coil pattern for each of the 4 phases (pins 1, 2, 3, 4).
void Stepper::stepMotor(int phase) {
  static const uint8_t four[4] = {0b1010, 0b0110, 0b0101, 0b1001};
  static const uint8_t two[4] = {0b01, 0b11, 0b10, 0b00};
  if (pinCount == 4) {
    for (int i = 0; i < 4; i++) digitalWrite(pins[i], (four[phase] >> (3 - i)) & 1);
  } else {
    for (int i = 0; i < 2; i++) digitalWrite(pins[i], (two[phase] >> (1 - i)) & 1);
  }
}
