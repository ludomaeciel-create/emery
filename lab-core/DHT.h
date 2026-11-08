// Emery Lab mini core: DHT11 / DHT22 temperature and humidity sensors, used
// the same way as the popular Arduino "DHT sensor library":
//   DHT dht(4, DHT22); dht.begin(); dht.readTemperature(); dht.readHumidity();
// It talks the sensor's real one-wire timing protocol. Written for Emery (MIT).
#pragma once
#include "Arduino.h"

#define DHT11 11
#define DHT21 21
#define DHT22 22
#define AM2302 22

class DHT {
public:
  DHT(uint8_t pin, uint8_t type, uint8_t count = 6) : pin(pin), type(type) { (void)count; }
  void begin(uint8_t usec = 55);
  /** °C (or °F with true); NAN if the sensor did not answer. */
  float readTemperature(bool fahrenheit = false, bool force = false);
  /** Relative humidity in %; NAN if the sensor did not answer. */
  float readHumidity(bool force = false);
  bool read(bool force = false);
private:
  uint32_t expect(uint8_t level);
  uint8_t pin, type, data[5] = {0, 0, 0, 0, 0};
  uint8_t pullTime = 55;
  unsigned long lastRead = 0;
  bool lastOk = false, started = false;
};
