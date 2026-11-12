// Emery Lab mini core: SPI (the Uno's hardware SPI on pins 11 MOSI, 12 MISO,
// 13 SCK). Tutorials for I2C screens include it out of habit, so it must be
// here. The lab has no SPI parts yet. Written for Emery (MIT).
#pragma once
#include "Arduino.h"

#define SPI_MODE0 0x00
#define SPI_MODE1 0x04
#define SPI_MODE2 0x08
#define SPI_MODE3 0x0C
#define SPI_CLOCK_DIV4 0x00
#define SPI_CLOCK_DIV16 0x01
#define SPI_CLOCK_DIV64 0x02
#define SPI_CLOCK_DIV128 0x03
#define SPI_CLOCK_DIV2 0x04
#define SPI_CLOCK_DIV8 0x05
#define SPI_CLOCK_DIV32 0x06

class SPISettings {
public:
  SPISettings(uint32_t clock = 4000000, uint8_t bitOrder = MSBFIRST, uint8_t mode = SPI_MODE0) : clock(clock), order(bitOrder), mode(mode) {}
  uint32_t clock;
  uint8_t order, mode;
};

class SPIClass {
public:
  void begin();
  void end() { SPCR &= ~(1 << SPE); }
  void beginTransaction(SPISettings s);
  void endTransaction() {}
  uint8_t transfer(uint8_t b) { SPDR = b; while (!(SPSR & (1 << SPIF))) {} return SPDR; }
  uint16_t transfer16(uint16_t w) { uint8_t hi = transfer(w >> 8); return (hi << 8) | transfer(w & 0xff); }
  void transfer(void *buf, size_t n) { uint8_t *p = (uint8_t *)buf; while (n--) { *p = transfer(*p); p++; } }
  void setBitOrder(uint8_t order) { if (order == LSBFIRST) SPCR |= 1 << DORD; else SPCR &= ~(1 << DORD); }
  void setDataMode(uint8_t mode) { SPCR = (SPCR & ~0x0C) | mode; }
  void setClockDivider(uint8_t div) { SPCR = (SPCR & ~0x03) | (div & 0x03); SPSR = (SPSR & ~1) | ((div >> 2) & 1); }
};
extern SPIClass SPI;
