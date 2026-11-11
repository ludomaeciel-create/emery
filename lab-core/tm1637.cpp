// Emery Lab mini core (MIT): TM1637Display. See TM1637Display.h.
// The TM1637 talks a two-wire protocol: START (DIO falls while CLK is high),
// bytes sent lowest bit first (DIO read when CLK rises), a 9th clock for the
// chip's acknowledge, STOP (DIO rises while CLK is high). Commands: 0x40 "write
// data", 0xC0 + digit "start at this digit" followed by the digits, 0x80 +
// 0x08 (on) + brightness.
#include "TM1637Display.h"

static const uint8_t DIGIT_SEGMENTS[16] = {
  0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F, // 0–9
  0x77, 0x7C, 0x39, 0x5E, 0x79, 0x71,                         // A b C d E F
};
static const uint8_t MINUS = SEG_G;

TM1637Display::TM1637Display(uint8_t pinClk, uint8_t pinDIO, unsigned int delayUs)
    : clk(pinClk), dio(pinDIO), brightness(0x0F), bitDelay(delayUs) {
  pinMode(clk, OUTPUT);
  pinMode(dio, OUTPUT);
  digitalWrite(clk, HIGH);
  digitalWrite(dio, HIGH);
}

void TM1637Display::setBrightness(uint8_t b, bool on) { brightness = (b & 0x07) | (on ? 0x08 : 0x00); }

void TM1637Display::start() {
  pinMode(clk, OUTPUT);
  pinMode(dio, OUTPUT);
  digitalWrite(clk, HIGH);
  digitalWrite(dio, HIGH);
  delayMicroseconds(bitDelay);
  digitalWrite(dio, LOW);
  delayMicroseconds(bitDelay);
}

void TM1637Display::stop() {
  digitalWrite(clk, LOW);
  digitalWrite(dio, LOW);
  delayMicroseconds(bitDelay);
  digitalWrite(clk, HIGH);
  delayMicroseconds(bitDelay);
  digitalWrite(dio, HIGH);
  delayMicroseconds(bitDelay);
}

void TM1637Display::writeByte(uint8_t b) {
  for (uint8_t i = 0; i < 8; i++) {
    digitalWrite(clk, LOW);
    digitalWrite(dio, b & 1);
    delayMicroseconds(bitDelay);
    digitalWrite(clk, HIGH);
    delayMicroseconds(bitDelay);
    b >>= 1;
  }
  // The 9th clock: the chip pulls DIO low to say it got the byte.
  digitalWrite(clk, LOW);
  digitalWrite(dio, HIGH);
  delayMicroseconds(bitDelay);
  digitalWrite(clk, HIGH);
  delayMicroseconds(bitDelay);
  digitalWrite(clk, LOW);
}

void TM1637Display::setSegments(const uint8_t segments[], uint8_t length, uint8_t pos) {
  start();
  writeByte(0x40); // write data, next digit after each byte
  stop();
  start();
  writeByte(0xC0 + (pos & 0x03));
  for (uint8_t k = 0; k < length; k++) writeByte(segments[k]);
  stop();
  start();
  writeByte(0x80 + (brightness & 0x0F));
  stop();
}

void TM1637Display::clear() {
  uint8_t blank[4] = {0, 0, 0, 0};
  setSegments(blank);
}

uint8_t TM1637Display::encodeDigit(uint8_t digit) { return DIGIT_SEGMENTS[digit & 0x0F]; }

void TM1637Display::showNumberDec(int num, bool leading_zero, uint8_t length, uint8_t pos) {
  showNumberDecEx(num, 0, leading_zero, length, pos);
}

void TM1637Display::showNumberDecEx(int num, uint8_t dots, bool leading_zero, uint8_t length, uint8_t pos) {
  showNumberBase(num, dots, leading_zero, length, pos, 10);
}

void TM1637Display::showNumberHexEx(uint16_t num, uint8_t dots, bool leading_zero, uint8_t length, uint8_t pos) {
  showNumberBase((int)num, dots, leading_zero, length, pos, 16);
}

void TM1637Display::showDots(uint8_t dots, uint8_t *digits) {
  for (uint8_t i = 0; i < 4; i++) {
    if (dots & 0x80) digits[i] |= SEG_DP;
    dots <<= 1;
  }
}

void TM1637Display::showNumberBase(int num, uint8_t dots, bool leading_zero, uint8_t length, uint8_t pos, uint8_t base) {
  if (length < 1) return;
  if (length > 4) length = 4;
  bool negative = base == 10 && num < 0;
  // Hex numbers are unsigned (0–FFFF).
  unsigned long n = base == 10 ? (negative ? -(long)num : num) : (uint16_t)num;
  uint8_t digits[4] = {0, 0, 0, 0};
  if (n == 0 && !leading_zero) {
    // "0" in the last place, the others blank.
    digits[length - 1] = DIGIT_SEGMENTS[0];
  } else {
    for (int i = length - 1; i >= 0; i--) {
      uint8_t d = n % base;
      if (n == 0 && !leading_zero && i < length - 1) {
        digits[i] = 0;
      } else {
        digits[i] = DIGIT_SEGMENTS[d];
      }
      n /= base;
    }
  }
  if (negative) {
    // The minus goes just before the first digit (or in front if it is full).
    int first = 0;
    while (first < length - 1 && digits[first] == 0) first++;
    if (first > 0) digits[first - 1] = MINUS;
    else if (length > 1) digits[0] = MINUS;
  }
  showDots(dots, digits);
  setSegments(digits, length, pos);
}
