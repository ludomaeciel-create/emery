// Emery Lab mini core: Servo, the same use as Arduino's Servo library
// (attach, write, writeMicroseconds, read, detach). Timer 1 sends each servo a
// pulse of 544–2400 µs every 20 ms. Written for Emery (MIT).
#pragma once
#include "Arduino.h"

class Servo {
public:
  uint8_t attach(int pin);
  /** With your own pulse range, e.g. attach(9, 1000, 2000) for an ESC. */
  uint8_t attach(int pin, int minUs, int maxUs);
  void detach();
  void write(int angle);
  void writeMicroseconds(int us);
  int read();
  bool attached();
private:
  int8_t index = -1;
  int16_t lo = 544, hi = 2400;
};
