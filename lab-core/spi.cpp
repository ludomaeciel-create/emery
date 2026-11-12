// Emery Lab mini core (MIT): SPI. See SPI.h.
#include "SPI.h"

SPIClass SPI;

void SPIClass::begin() {
  pinMode(10, OUTPUT); // SS must be an output for the Uno to stay the SPI master
  digitalWrite(10, HIGH);
  pinMode(11, OUTPUT);
  pinMode(13, OUTPUT);
  SPCR = (1 << SPE) | (1 << MSTR);
}

void SPIClass::beginTransaction(SPISettings s) {
  setBitOrder(s.order);
  setDataMode(s.mode);
  // The fastest divider not faster than asked (16 MHz / 2, 4, 8…).
  uint8_t div = s.clock >= 8000000 ? SPI_CLOCK_DIV2 : s.clock >= 4000000 ? SPI_CLOCK_DIV4 : s.clock >= 2000000 ? SPI_CLOCK_DIV8 : s.clock >= 1000000 ? SPI_CLOCK_DIV16 : s.clock >= 500000 ? SPI_CLOCK_DIV32 : s.clock >= 250000 ? SPI_CLOCK_DIV64 : SPI_CLOCK_DIV128;
  setClockDivider(div);
}
