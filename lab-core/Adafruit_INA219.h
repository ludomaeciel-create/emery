// Emery Lab mini core: INA219 current and voltage sensor on I2C (0.1 Ω shunt),
// used like the Adafruit library: ina.begin(); ina.getCurrent_mA();
// ina.getBusVoltage_V(); ina.getShuntVoltage_mV(); ina.getPower_mW().
// Written for Emery (MIT) from the TI datasheet.
#pragma once
#include "lab_i2c.h"

class Adafruit_INA219 {
public:
  Adafruit_INA219(uint8_t a = 0x40) : addr(a) {}
  /** true if the chip answered. */
  bool begin(void* = nullptr) {
    Wire.begin();
    uint8_t cfg[3] = {0x00, 0x39, 0x9F}; // 32 V, ±320 mV, 12-bit, continuous
    return labI2cWrite(addr, cfg, 3);
  }
  void setCalibration_32V_2A() {}
  void setCalibration_32V_1A() {}
  void setCalibration_16V_400mA() {}
  float getShuntVoltage_mV() { return reg(0x01) * 0.01f; }
  float getBusVoltage_V() { return ((uint16_t)reg(0x02) >> 3) * 0.004f; }
  /** The shunt is 0.1 Ω: 1 mV across it is 10 mA. */
  float getCurrent_mA() { return getShuntVoltage_mV() * 10.0f; }
  float getPower_mW() { return getBusVoltage_V() * getCurrent_mA(); }
  bool success() { return ok; }
private:
  int16_t reg(uint8_t r) {
    uint8_t b[2] = {0, 0};
    ok = labI2cRead(addr, r, b, 2);
    return (int16_t)(((uint16_t)b[0] << 8) | b[1]);
  }
  uint8_t addr;
  bool ok = false;
};
