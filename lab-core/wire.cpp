// I2C master on the ATmega328P's TWI hardware at 100 kHz. Emery (MIT).
#include "Wire.h"
#include <avr/io.h>

TwoWire Wire;

static bool twiWait() {
  unsigned long start = micros();
  while (!(TWCR & (1 << TWINT))) if (micros() - start > 5000) return false;
  return true;
}

void TwoWire::begin() {
  TWSR = 0;                                 // prescaler 1
  TWBR = ((F_CPU / 100000UL) - 16) / 2;     // 100 kHz
  TWCR = (1 << TWEN);
}

void TwoWire::beginTransmission(uint8_t address) {
  addr = address;
  len = 0;
}

size_t TwoWire::write(uint8_t b) {
  if (len >= sizeof(buf)) return 0;
  buf[len++] = b;
  return 1;
}

// 0 = sent, 2 = nobody answered at that address, 4 = bus error.
// sendStop = false keeps the bus for a read right after (a repeated START).
uint8_t TwoWire::endTransmission(bool sendStop) {
  TWCR = (1 << TWINT) | (1 << TWSTA) | (1 << TWEN);           // START
  if (!twiWait()) return 4;
  TWDR = addr << 1;                                           // address + write
  TWCR = (1 << TWINT) | (1 << TWEN);
  if (!twiWait()) return 4;
  uint8_t result = 0;
  if ((TWSR & 0xF8) != 0x18) result = 2;                      // no ACK
  for (uint8_t i = 0; i < len && !result; i++) {
    TWDR = buf[i];
    TWCR = (1 << TWINT) | (1 << TWEN);
    if (!twiWait()) { result = 4; break; }
    if ((TWSR & 0xF8) != 0x28) result = 3;
  }
  if (sendStop || result) TWCR = (1 << TWINT) | (1 << TWSTO) | (1 << TWEN); // STOP
  return result;
}

// Read `quantity` bytes from a device; returns how many arrived.
uint8_t TwoWire::requestFrom(uint8_t address, uint8_t quantity, bool sendStop) {
  rxLen = rxPos = 0;
  if (quantity > sizeof(rxBuf)) quantity = sizeof(rxBuf);
  TWCR = (1 << TWINT) | (1 << TWSTA) | (1 << TWEN);           // (repeated) START
  if (!twiWait()) return 0;
  TWDR = (address << 1) | 1;                                  // address + read
  TWCR = (1 << TWINT) | (1 << TWEN);
  if (!twiWait() || (TWSR & 0xF8) != 0x40) {                  // no ACK
    TWCR = (1 << TWINT) | (1 << TWSTO) | (1 << TWEN);
    return 0;
  }
  for (uint8_t i = 0; i < quantity; i++) {
    bool last = i == quantity - 1;                            // NACK the last byte
    TWCR = (1 << TWINT) | (1 << TWEN) | (last ? 0 : (1 << TWEA));
    if (!twiWait()) break;
    rxBuf[rxLen++] = TWDR;
  }
  if (sendStop) TWCR = (1 << TWINT) | (1 << TWSTO) | (1 << TWEN);
  return rxLen;
}
