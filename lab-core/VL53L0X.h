// Emery Lab mini core: VL53L0X laser distance sensor on I2C, used like the
// Pololu library: sensor.setTimeout(500); sensor.init();
// sensor.readRangeSingleMillimeters(); sensor.timeoutOccurred().
// Out of range reads 8190. Written for Emery (MIT).
#pragma once
#include "lab_i2c.h"

class VL53L0X {
public:
  void setAddress(uint8_t a) { labI2cWrite8(addr, 0x8A, a & 0x7F); addr = a; }
  uint8_t getAddress() { return addr; }
  /** true if a VL53L0X answered (model ID 0xEE). */
  bool init(bool = true) {
    Wire.begin();
    uint8_t id = 0;
    return labI2cRead(addr, 0xC0, &id, 1) && id == 0xEE;
  }
  void setTimeout(uint16_t ms) { timeout = ms; }
  uint16_t getTimeout() { return timeout; }
  bool timeoutOccurred() { bool t = timedOut; timedOut = false; return t; }
  bool setMeasurementTimingBudget(uint32_t) { return true; }
  bool setSignalRateLimit(float) { return true; }
  void startContinuous(uint32_t = 0) { labI2cWrite8(addr, 0x00, 0x02); }
  void stopContinuous() { labI2cWrite8(addr, 0x00, 0x01); }
  uint16_t readRangeContinuousMillimeters() { return result(); }
  uint16_t readRangeSingleMillimeters() {
    labI2cWrite8(addr, 0x00, 0x01); // SYSRANGE_START
    return result();
  }
private:
  uint16_t result() {
    uint32_t t0 = millis();
    uint8_t st = 0;
    while (!(labI2cRead(addr, 0x13, &st, 1) && (st & 0x07))) {
      if (timeout && millis() - t0 > timeout) { timedOut = true; return 65535; }
    }
    uint8_t b[2] = {0, 0};
    labI2cRead(addr, 0x1E, b, 2);
    labI2cWrite8(addr, 0x0B, 0x01); // clear the interrupt
    return (uint16_t)(((uint16_t)b[0] << 8) | b[1]);
  }
  uint8_t addr = 0x29;
  uint16_t timeout = 0;
  bool timedOut = false;
};
