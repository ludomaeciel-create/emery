// Emery Lab mini core: Wire (I2C master): begin, beginTransmission, write,
// endTransmission, requestFrom, available, read. Written for Emery (MIT).
#pragma once
#include "Arduino.h"

class TwoWire {
public:
  void begin();
  void beginTransmission(uint8_t address);
  size_t write(uint8_t b);
  uint8_t endTransmission(bool sendStop = true);
  uint8_t requestFrom(uint8_t address, uint8_t quantity, bool sendStop = true);
  int available() { return rxLen - rxPos; }
  int read() { return rxPos < rxLen ? rxBuf[rxPos++] : -1; }
private:
  uint8_t addr = 0;
  uint8_t buf[32];
  uint8_t len = 0;
  uint8_t rxBuf[32];
  uint8_t rxLen = 0, rxPos = 0;
};
extern TwoWire Wire;
