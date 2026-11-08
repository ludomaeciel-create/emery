// DHT11 / DHT22 driver for the Emery Lab mini core. Emery (MIT).
#include "DHT.h"
#include <avr/interrupt.h>

void DHT::begin(uint8_t usec) {
  pullTime = usec;
  pinMode(pin, INPUT_PULLUP);
  started = false;
}

// How long the line stays at `level`, counted in loop turns (0 = too long).
uint32_t DHT::expect(uint8_t level) {
  uint32_t count = 0;
  while (digitalRead(pin) == level)
    if (++count >= 4000) return 0;
  return count;
}

bool DHT::read(bool force) {
  // The sensor needs 2 seconds between readings (1 s for a DHT11).
  unsigned long now = millis();
  if (!force && started && now - lastRead < (type == DHT11 ? 1000UL : 2000UL)) return lastOk;
  started = true;
  lastRead = now;
  for (uint8_t i = 0; i < 5; i++) data[i] = 0;

  // Wake it up: hold the line LOW (18 ms for a DHT11, about 1 ms for a DHT22).
  pinMode(pin, INPUT_PULLUP);
  delay(1);
  pinMode(pin, OUTPUT);
  digitalWrite(pin, LOW);
  if (type == DHT11) delay(20);
  else delayMicroseconds(1100);

  uint32_t lows[40], highs[40];
  cli();
  pinMode(pin, INPUT_PULLUP); // let go: the sensor answers after 20-40 µs
  expect(HIGH);
  bool ok = expect(LOW) && expect(HIGH); // its "I'm here": 80 µs LOW, 80 µs HIGH
  for (uint8_t i = 0; ok && i < 40; i++) {
    lows[i] = expect(LOW);   // every bit starts with 50 µs LOW,
    highs[i] = expect(HIGH); // then 26 µs HIGH for a 0 or 70 µs for a 1
    if (!lows[i] || !highs[i]) ok = false;
  }
  sei();
  if (!ok) return lastOk = false;
  for (uint8_t i = 0; i < 40; i++) {
    data[i / 8] <<= 1;
    if (highs[i] > lows[i]) data[i / 8] |= 1;
  }
  // The fifth byte is a check: the sum of the first four.
  lastOk = data[4] == (uint8_t)(data[0] + data[1] + data[2] + data[3]);
  return lastOk;
}

float DHT::readTemperature(bool fahrenheit, bool force) {
  if (!read(force)) return NAN;
  float t;
  if (type == DHT11) t = data[2] + (data[3] & 0x0F) * 0.1;
  else {
    t = (((uint16_t)(data[2] & 0x7F)) << 8 | data[3]) * 0.1;
    if (data[2] & 0x80) t = -t;
  }
  return fahrenheit ? t * 1.8 + 32 : t;
}

float DHT::readHumidity(bool force) {
  if (!read(force)) return NAN;
  if (type == DHT11) return data[0] + data[1] * 0.1;
  return (((uint16_t)data[0]) << 8 | data[1]) * 0.1;
}
