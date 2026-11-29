// Emery Lab mini core: AHT10 / AHT20 / AHT21 temperature and humidity on I2C
// (address 0x38), used like the Adafruit library: aht.begin();
// aht.getEvent(&humidity, &temp); temp.temperature, humidity.relative_humidity.
// Written for Emery (MIT) from the Aosong datasheet.
#pragma once
#include "lab_i2c.h"
#include "Adafruit_Sensor.h"

class Adafruit_AHTX0 {
public:
  bool begin(void* = nullptr, int32_t = 0, uint8_t a = 0x38) {
    addr = a;
    Wire.begin();
    delay(20);
    uint8_t st = 0;
    if (!labI2cReadRaw(addr, &st, 1)) return false;
    if (!(st & 0x08)) { uint8_t cal[3] = {0xBE, 0x08, 0x00}; labI2cWrite(addr, cal, 3); }
    return true;
  }
  bool getEvent(sensors_event_t* humidity, sensors_event_t* temp) {
    uint8_t go[3] = {0xAC, 0x33, 0x00};
    if (!labI2cWrite(addr, go, 3)) return false;
    delay(80);
    uint8_t b[6];
    if (!labI2cReadRaw(addr, b, 6) || (b[0] & 0x80)) return false;
    uint32_t h = ((uint32_t)b[1] << 12) | ((uint32_t)b[2] << 4) | (b[3] >> 4);
    uint32_t t = ((uint32_t)(b[3] & 0x0F) << 16) | ((uint32_t)b[4] << 8) | b[5];
    if (humidity) humidity->relative_humidity = h * 100.0f / 1048576.0f;
    if (temp) temp->temperature = t * 200.0f / 1048576.0f - 50;
    return true;
  }
  uint8_t getStatus() { uint8_t s = 0xFF; labI2cReadRaw(addr, &s, 1); return s; }
private:
  uint8_t addr = 0x38;
};
