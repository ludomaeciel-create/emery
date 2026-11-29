// Emery Lab mini core: small I2C helpers the sensor libraries share.
// Written for Emery (MIT).
#pragma once
#include "Arduino.h"
#include "Wire.h"

/** Writes `n` bytes to the chip; true if it answered. */
static inline bool labI2cWrite(uint8_t addr, const uint8_t* bytes, uint8_t n) {
  Wire.beginTransmission(addr);
  for (uint8_t i = 0; i < n; i++) Wire.write(bytes[i]);
  return Wire.endTransmission() == 0;
}
/** Writes one register. */
static inline bool labI2cWrite8(uint8_t addr, uint8_t reg, uint8_t v) {
  uint8_t b[2] = {reg, v};
  return labI2cWrite(addr, b, 2);
}
/** Reads `n` bytes starting at register `reg` (repeated start). */
static inline bool labI2cRead(uint8_t addr, uint8_t reg, uint8_t* out, uint8_t n) {
  Wire.beginTransmission(addr);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom(addr, n) != n) return false;
  for (uint8_t i = 0; i < n; i++) out[i] = (uint8_t)Wire.read();
  return true;
}
/** Reads `n` bytes with no register first (chips that answer a command). */
static inline bool labI2cReadRaw(uint8_t addr, uint8_t* out, uint8_t n) {
  if (Wire.requestFrom(addr, n) != n) return false;
  for (uint8_t i = 0; i < n; i++) out[i] = (uint8_t)Wire.read();
  return true;
}
