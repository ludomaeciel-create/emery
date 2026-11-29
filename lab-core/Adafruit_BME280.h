// Emery Lab mini core: BME280 temperature, humidity and air pressure on I2C,
// used like the Adafruit library: bme.begin(0x76); bme.readTemperature();
// bme.readHumidity(); bme.readPressure() (Pa); bme.readAltitude(1013.25).
// Reads the chip's calibration and uses Bosch's formulas from the datasheet.
// Written for Emery (MIT).
#pragma once
#include "lab_i2c.h"

#define BME280_ADDRESS 0x77
#define BME280_ADDRESS_ALTERNATE 0x76

class Adafruit_BME280 {
public:
  /** true if a BME280 answered (chip ID 0x60). Most cheap boards are 0x76. */
  bool begin(uint8_t a = BME280_ADDRESS, void* = nullptr) {
    addr = a;
    Wire.begin();
    if (r8(0xD0) != 0x60) return false;
    uint8_t c[26];
    labI2cRead(addr, 0x88, c, 24);
    T1 = c[0] | (c[1] << 8); T2 = c[2] | (c[3] << 8); T3 = c[4] | (c[5] << 8);
    P1 = c[6] | (c[7] << 8); P2 = c[8] | (c[9] << 8); P3 = c[10] | (c[11] << 8); P4 = c[12] | (c[13] << 8);
    P5 = c[14] | (c[15] << 8); P6 = c[16] | (c[17] << 8); P7 = c[18] | (c[19] << 8); P8 = c[20] | (c[21] << 8); P9 = c[22] | (c[23] << 8);
    H1 = r8(0xA1);
    uint8_t h[7];
    labI2cRead(addr, 0xE1, h, 7);
    H2 = (int16_t)(h[0] | (h[1] << 8)); H3 = h[2];
    H4 = (int16_t)((h[3] << 4) | (h[4] & 0x0F)); H5 = (int16_t)((h[5] << 4) | (h[4] >> 4)); H6 = (int8_t)h[6];
    labI2cWrite8(addr, 0xF2, 0x01); // humidity ×1
    labI2cWrite8(addr, 0xF4, 0x27); // temperature ×1, pressure ×1, measuring all the time
    return true;
  }
  float readTemperature() {
    int32_t adc = (int32_t)(r24(0xFA) >> 4);
    int32_t v1 = ((((adc >> 3) - ((int32_t)T1 << 1))) * ((int32_t)T2)) >> 11;
    int32_t v2 = (((((adc >> 4) - ((int32_t)T1)) * ((adc >> 4) - ((int32_t)T1))) >> 12) * ((int32_t)T3)) >> 14;
    tFine = v1 + v2;
    return ((tFine * 5 + 128) >> 8) / 100.0f;
  }
  /** Pa (divide by 100 for hPa). */
  float readPressure() {
    readTemperature();
    int32_t adc = (int32_t)(r24(0xF7) >> 4);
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
  /** % relative humidity. */
  float readHumidity() {
    readTemperature();
    uint8_t b[2] = {0, 0};
    labI2cRead(addr, 0xFD, b, 2);
    int32_t adc = ((int32_t)b[0] << 8) | b[1];
    int32_t v = tFine - 76800;
    v = (((((adc << 14) - (((int32_t)H4) << 20) - (((int32_t)H5) * v)) + 16384) >> 15) *
         (((((((v * ((int32_t)H6)) >> 10) * (((v * ((int32_t)H3)) >> 11) + 32768)) >> 10) + 2097152) * ((int32_t)H2) + 8192) >> 14));
    v = v - (((((v >> 15) * (v >> 15)) >> 7) * ((int32_t)H1)) >> 4);
    if (v < 0) v = 0;
    if (v > 419430400) v = 419430400;
    return (v >> 12) / 1024.0f;
  }
  float readAltitude(float seaLevelhPa = 1013.25f) {
    float hPa = readPressure() / 100;
    return 44330 * (1.0 - pow(hPa / seaLevelhPa, 0.1903));
  }
  uint32_t sensorID() { return r8(0xD0); }
private:
  uint8_t r8(uint8_t reg) { uint8_t v = 0; labI2cRead(addr, reg, &v, 1); return v; }
  uint32_t r24(uint8_t reg) { uint8_t b[3] = {0, 0, 0}; labI2cRead(addr, reg, b, 3); return ((uint32_t)b[0] << 16) | ((uint32_t)b[1] << 8) | b[2]; }
  uint8_t addr = BME280_ADDRESS;
  uint16_t T1 = 0, P1 = 0;
  int16_t T2 = 0, T3 = 0, P2 = 0, P3 = 0, P4 = 0, P5 = 0, P6 = 0, P7 = 0, P8 = 0, P9 = 0;
  uint8_t H1 = 0, H3 = 0;
  int16_t H2 = 0, H4 = 0, H5 = 0;
  int8_t H6 = 0;
  int32_t tFine = 0;
};
