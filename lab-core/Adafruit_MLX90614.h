// Emery Lab mini core: MLX90614 infrared thermometer on I2C (address 0x5A),
// used like the Adafruit library: mlx.begin(); mlx.readObjectTempC();
// mlx.readAmbientTempC(). Written for Emery (MIT) from the Melexis datasheet
// (RAM 0x06 ambient, 0x07 object, 0.02 K per step).
#pragma once
#include "lab_i2c.h"

#define MLX90614_I2CADDR 0x5A

class Adafruit_MLX90614 {
public:
  bool begin(uint8_t a = MLX90614_I2CADDR, void* = nullptr) {
    addr = a;
    Wire.begin();
    uint8_t b[3];
    return labI2cRead(addr, 0x06, b, 3);
  }
  double readObjectTempC() { return temp(0x07); }
  double readAmbientTempC() { return temp(0x06); }
  double readObjectTempF() { return readObjectTempC() * 9 / 5 + 32; }
  double readAmbientTempF() { return readAmbientTempC() * 9 / 5 + 32; }
private:
  double temp(uint8_t reg) {
    uint8_t b[3];
    if (!labI2cRead(addr, reg, b, 3)) return NAN;
    return (uint16_t)(((uint16_t)b[1] << 8) | b[0]) * 0.02 - 273.15;
  }
  uint8_t addr = MLX90614_I2CADDR;
};
