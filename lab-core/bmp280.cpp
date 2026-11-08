// BMP280 driver for the Emery Lab mini core, with Bosch's compensation
// formulas from the datasheet. Emery (MIT).
#include "Adafruit_BMP280.h"

uint8_t Adafruit_BMP280::read8(uint8_t reg) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.endTransmission(false);
  Wire.requestFrom(addr, (uint8_t)1);
  int v = Wire.read();
  return v < 0 ? 0 : v;
}

uint16_t Adafruit_BMP280::read16LE(uint8_t reg) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.endTransmission(false);
  Wire.requestFrom(addr, (uint8_t)2);
  uint16_t lo = Wire.read() & 0xFF, hi = Wire.read() & 0xFF;
  return lo | (hi << 8);
}

uint32_t Adafruit_BMP280::read24(uint8_t reg) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.endTransmission(false);
  Wire.requestFrom(addr, (uint8_t)3);
  uint32_t v = 0;
  for (uint8_t i = 0; i < 3; i++) v = (v << 8) | (Wire.read() & 0xFF);
  return v;
}

void Adafruit_BMP280::write8(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  Wire.write(value);
  Wire.endTransmission();
}

bool Adafruit_BMP280::begin(uint8_t a, uint8_t chipid) {
  addr = a;
  Wire.begin();
  if (read8(0xD0) != chipid) return false;
  // Factory calibration, stored in the chip.
  T1 = read16LE(0x88); T2 = read16LE(0x8A); T3 = read16LE(0x8C);
  P1 = read16LE(0x8E); P2 = read16LE(0x90); P3 = read16LE(0x92);
  P4 = read16LE(0x94); P5 = read16LE(0x96); P6 = read16LE(0x98);
  P7 = read16LE(0x9A); P8 = read16LE(0x9C); P9 = read16LE(0x9E);
  write8(0xF5, 0x00); // no filter
  write8(0xF4, 0x57); // temperature ×2, pressure ×16, measuring all the time
  return true;
}

float Adafruit_BMP280::readTemperature() {
  int32_t adc = read24(0xFA) >> 4;
  int32_t v1 = ((((adc >> 3) - ((int32_t)T1 << 1))) * ((int32_t)T2)) >> 11;
  int32_t v2 = (((((adc >> 4) - ((int32_t)T1)) * ((adc >> 4) - ((int32_t)T1))) >> 12) * ((int32_t)T3)) >> 14;
  tFine = v1 + v2;
  return ((tFine * 5 + 128) >> 8) / 100.0;
}

float Adafruit_BMP280::readPressure() {
  readTemperature(); // the pressure formula needs the temperature
  int32_t adc = read24(0xF7) >> 4;
  int64_t v1 = ((int64_t)tFine) - 128000;
  int64_t v2 = v1 * v1 * (int64_t)P6;
  v2 = v2 + ((v1 * (int64_t)P5) << 17);
  v2 = v2 + (((int64_t)P4) << 35);
  v1 = ((v1 * v1 * (int64_t)P3) >> 8) + ((v1 * (int64_t)P2) << 12);
  v1 = (((((int64_t)1) << 47) + v1)) * ((int64_t)P1) >> 33;
  if (v1 == 0) return 0;
  int64_t p = 1048576 - adc;
  p = (((p << 31) - v2) * 3125) / v1;
  v1 = (((int64_t)P9) * (p >> 13) * (p >> 13)) >> 25;
  v2 = (((int64_t)P8) * p) >> 19;
  p = ((p + v1 + v2) >> 8) + (((int64_t)P7) << 4);
  return (float)p / 256;
}

float Adafruit_BMP280::readAltitude(float seaLevelhPa) {
  float hPa = readPressure() / 100;
  return 44330 * (1.0 - pow(hPa / seaLevelhPa, 0.1903));
}
