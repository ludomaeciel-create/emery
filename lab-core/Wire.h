// Emery Lab mini core: Wire (I2C master), the part LCD backpacks need:
// begin, beginTransmission, write, endTransmission. Written for Emery (MIT).
#pragma once
#include "Arduino.h"

class TwoWire {
public:
  void begin();
  void beginTransmission(uint8_t address);
  size_t write(uint8_t b);
  uint8_t endTransmission();
private:
  uint8_t addr = 0;
  uint8_t buf[32];
  uint8_t len = 0;
};
extern TwoWire Wire;
