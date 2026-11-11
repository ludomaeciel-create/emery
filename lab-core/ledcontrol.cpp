// Emery Lab mini core (MIT): LedControl. See LedControl.h.
// The MAX7219 takes 16-bit words, most significant bit first, clocked in on
// CLK's rising edge while CS is LOW: 4 bits of register, 8 of data. Chained
// chips pass the bits on, so a word for chip N is followed by N empty words.
// CS rising makes every chip take the word it holds. Registers: 1–8 the rows
// (digits), 9 decode mode, 10 intensity, 11 scan limit, 12 shutdown, 15 test.
#include "LedControl.h"

#define REG_DECODE 9
#define REG_INTENSITY 10
#define REG_SCANLIMIT 11
#define REG_SHUTDOWN 12
#define REG_TEST 15

// Segments for setDigit / setChar, bit 6 = A … bit 0 = G, bit 7 = DP (the chip's no-decode order).
static uint8_t charSegments(char c) {
  switch (c) {
    case '0': return 0x7E; case '1': return 0x30; case '2': return 0x6D; case '3': return 0x79;
    case '4': return 0x33; case '5': return 0x5B; case '6': return 0x5F; case '7': return 0x70;
    case '8': return 0x7F; case '9': return 0x7B;
    case 'a': case 'A': return 0x77; case 'b': case 'B': return 0x1F; case 'c': case 'C': return 0x4E;
    case 'd': case 'D': return 0x3D; case 'e': case 'E': return 0x4F; case 'f': case 'F': return 0x47;
    case 'h': case 'H': return 0x37; case 'l': case 'L': return 0x0E; case 'p': case 'P': return 0x67;
    case '-': return 0x01; case '_': return 0x08; case '.': return 0x80;
    default: return 0x00;
  }
}

LedControl::LedControl(int dataPin, int clkPin, int csPin, int numDevices)
    : din(dataPin), clk(clkPin), cs(csPin), count(numDevices < 1 ? 1 : numDevices > 8 ? 8 : numDevices) {
  pinMode(din, OUTPUT);
  pinMode(clk, OUTPUT);
  pinMode(cs, OUTPUT);
  digitalWrite(cs, HIGH);
  for (uint8_t i = 0; i < 64; i++) status[i] = 0;
  for (uint8_t a = 0; a < count; a++) {
    send(a, REG_TEST, 0);
    setScanLimit(a, 7);
    send(a, REG_DECODE, 0);
    clearDisplay(a);
    shutdown(a, true);
  }
}

void LedControl::send(int addr, uint8_t reg, uint8_t data) {
  digitalWrite(cs, LOW);
  // The farthest chip's word goes first; the others get "no-op" (register 0).
  for (int a = count - 1; a >= 0; a--) {
    shiftOut(din, clk, MSBFIRST, a == addr ? reg : 0);
    shiftOut(din, clk, MSBFIRST, a == addr ? data : 0);
  }
  digitalWrite(cs, HIGH);
}

void LedControl::shutdown(int addr, bool b) {
  if (addr < 0 || addr >= count) return;
  send(addr, REG_SHUTDOWN, b ? 0 : 1);
}

void LedControl::setScanLimit(int addr, int limit) {
  if (addr < 0 || addr >= count || limit < 0 || limit > 7) return;
  send(addr, REG_SCANLIMIT, limit);
}

void LedControl::setIntensity(int addr, int intensity) {
  if (addr < 0 || addr >= count || intensity < 0 || intensity > 15) return;
  send(addr, REG_INTENSITY, intensity);
}

void LedControl::clearDisplay(int addr) {
  if (addr < 0 || addr >= count) return;
  for (uint8_t r = 0; r < 8; r++) {
    status[addr * 8 + r] = 0;
    send(addr, r + 1, 0);
  }
}

void LedControl::setLed(int addr, int row, int col, boolean state) {
  if (addr < 0 || addr >= count || row < 0 || row > 7 || col < 0 || col > 7) return;
  uint8_t mask = 0x80 >> col;
  if (state) status[addr * 8 + row] |= mask;
  else status[addr * 8 + row] &= ~mask;
  send(addr, row + 1, status[addr * 8 + row]);
}

void LedControl::setRow(int addr, int row, byte value) {
  if (addr < 0 || addr >= count || row < 0 || row > 7) return;
  status[addr * 8 + row] = value;
  send(addr, row + 1, value);
}

void LedControl::setColumn(int addr, int col, byte value) {
  if (addr < 0 || addr >= count || col < 0 || col > 7) return;
  for (uint8_t r = 0; r < 8; r++) setLed(addr, r, col, (value >> (7 - r)) & 1);
}

void LedControl::setDigit(int addr, int digit, byte value, boolean dp) {
  if (addr < 0 || addr >= count || digit < 0 || digit > 7 || value > 15) return;
  const char hex[] = "0123456789ABCDEF";
  setChar(addr, digit, hex[value], dp);
}

void LedControl::setChar(int addr, int digit, char value, boolean dp) {
  if (addr < 0 || addr >= count || digit < 0 || digit > 7) return;
  uint8_t v = charSegments(value) | (dp ? 0x80 : 0);
  status[addr * 8 + digit] = v;
  send(addr, digit + 1, v);
}
