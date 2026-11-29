// Emery Lab mini core: SHT30/SHT31/SHT35 temperature and humidity on I2C, used
// like the Adafruit library: sht.begin(0x44); sht.readTemperature();
// sht.readHumidity(). Written for Emery (MIT) from the Sensirion datasheet
// (command 0x2400, CRC-8 0x31).
#pragma once
#include "lab_i2c.h"

class Adafruit_SHT31 {
public:
  bool begin(uint8_t a = 0x44) {
    addr = a;
    Wire.begin();
    uint8_t reset[2] = {0x30, 0xA2};
    return labI2cWrite(addr, reset, 2);
  }
  float readTemperature() { float t, h; return readBoth(&t, &h) ? t : NAN; }
  float readHumidity() { float t, h; return readBoth(&t, &h) ? h : NAN; }
  bool readBoth(float* t, float* h) {
    uint8_t cmd[2] = {0x24, 0x00};
    if (!labI2cWrite(addr, cmd, 2)) return false;
    delay(20);
    uint8_t b[6];
    if (!labI2cReadRaw(addr, b, 6) || crc(b) != b[2] || crc(b + 3) != b[5]) return false;
    *t = -45 + 175.0f * (uint16_t)(((uint16_t)b[0] << 8) | b[1]) / 65535.0f;
    *h = 100.0f * (uint16_t)(((uint16_t)b[3] << 8) | b[4]) / 65535.0f;
    return true;
  }
  void heater(bool on) { uint8_t c[2] = {0x30, (uint8_t)(on ? 0x6D : 0x66)}; labI2cWrite(addr, c, 2); heat = on; }
  bool isHeaterEnabled() { return heat; }
private:
  static uint8_t crc(const uint8_t* d) {
    uint8_t c = 0xFF;
    for (uint8_t i = 0; i < 2; i++) { c ^= d[i]; for (uint8_t b = 0; b < 8; b++) c = c & 0x80 ? (c << 1) ^ 0x31 : c << 1; }
    return c;
  }
  uint8_t addr = 0x44;
  bool heat = false;
};
