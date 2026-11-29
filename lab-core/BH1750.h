// Emery Lab mini core: BH1750 light meter (lux) on I2C, used like the popular
// library of the same name:  BH1750 light; light.begin(); light.readLightLevel();
// Written for Emery (MIT) from the ROHM datasheet.
#pragma once
#include "lab_i2c.h"

class BH1750 {
public:
  enum Mode { UNCONFIGURED = 0, CONTINUOUS_HIGH_RES_MODE = 0x10, CONTINUOUS_HIGH_RES_MODE_2 = 0x11, CONTINUOUS_LOW_RES_MODE = 0x13, ONE_TIME_HIGH_RES_MODE = 0x20, ONE_TIME_HIGH_RES_MODE_2 = 0x21, ONE_TIME_LOW_RES_MODE = 0x23 };
  BH1750(uint8_t addr = 0x23) : addr(addr) {}
  /** true if the chip answered (0x23, or 0x5C with ADDR to 3.3 V). */
  bool begin(Mode m = CONTINUOUS_HIGH_RES_MODE, uint8_t a = 0, void* = nullptr) {
    if (a) addr = a;
    Wire.begin();
    uint8_t on = 0x01;
    if (!labI2cWrite(addr, &on, 1)) return false;
    return configure(m);
  }
  bool configure(Mode m) { mode = m; uint8_t b = (uint8_t)m; return labI2cWrite(addr, &b, 1); }
  bool measurementReady(bool = false) { return true; }
  /** Lux (−1 if the chip did not answer, −2 if not started). */
  float readLightLevel() {
    if (mode == UNCONFIGURED) return -2;
    if (mode >= ONE_TIME_HIGH_RES_MODE) configure(mode);
    uint8_t b[2];
    if (!labI2cReadRaw(addr, b, 2)) return -1;
    float lux = (uint16_t)(((uint16_t)b[0] << 8) | b[1]) / 1.2f;
    if (mode == CONTINUOUS_HIGH_RES_MODE_2 || mode == ONE_TIME_HIGH_RES_MODE_2) lux /= 2;
    return lux;
  }
private:
  uint8_t addr;
  Mode mode = UNCONFIGURED;
};
