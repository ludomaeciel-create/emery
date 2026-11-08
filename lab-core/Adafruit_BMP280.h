// Emery Lab mini core: BMP280 air pressure and temperature sensor on I2C, used
// the same way as the popular Arduino library of the same name:
//   Adafruit_BMP280 bmp; bmp.begin(0x76); bmp.readPressure(); bmp.readTemperature();
// It reads the chip's real registers and calibration. Written for Emery (MIT).
#pragma once
#include "Arduino.h"
#include "Wire.h"

#define BMP280_ADDRESS 0x77
#define BMP280_ADDRESS_ALT 0x76
#define BMP280_CHIPID 0x58

class Adafruit_BMP280 {
public:
  Adafruit_BMP280() {}
  /** true if a BMP280 answered at this address (0x76 on most modules, 0x77 on some). */
  bool begin(uint8_t addr = BMP280_ADDRESS, uint8_t chipid = BMP280_CHIPID);
  /** °C */
  float readTemperature();
  /** Pa (divide by 100 for hPa) */
  float readPressure();
  /** Metres above sea level, from the pressure (seaLevelhPa: today's sea-level pressure). */
  float readAltitude(float seaLevelhPa = 1013.25);
private:
  uint8_t read8(uint8_t reg);
  uint16_t read16LE(uint8_t reg);
  uint32_t read24(uint8_t reg);
  void write8(uint8_t reg, uint8_t value);
  uint8_t addr = BMP280_ADDRESS;
  uint16_t T1 = 0, P1 = 0;
  int16_t T2 = 0, T3 = 0, P2 = 0, P3 = 0, P4 = 0, P5 = 0, P6 = 0, P7 = 0, P8 = 0, P9 = 0;
  int32_t tFine = 0;
};
