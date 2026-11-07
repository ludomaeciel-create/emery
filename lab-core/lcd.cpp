// HD44780 in 4-bit mode through a PCF8574: P0 = RS, P1 = RW, P2 = EN,
// P3 = backlight, P4–P7 = D4–D7. Emery (MIT).
#include "LiquidCrystal_I2C.h"

#define RS 0x01
#define EN 0x04

void LiquidCrystal_I2C::expander(uint8_t data) {
  Wire.beginTransmission(addr);
  Wire.write(data | light);
  Wire.endTransmission();
}

void LiquidCrystal_I2C::nibble(uint8_t bits) {
  expander(bits);
  expander(bits | EN);   // the screen reads D4–D7 when EN falls
  delayMicroseconds(1);
  expander(bits & ~EN);
  delayMicroseconds(50);
}

void LiquidCrystal_I2C::send(uint8_t value, uint8_t mode) {
  nibble((value & 0xF0) | mode);
  nibble(((value << 4) & 0xF0) | mode);
}

void LiquidCrystal_I2C::command(uint8_t c) { send(c, 0); }
void LiquidCrystal_I2C::write(uint8_t c) { send(c, RS); }

void LiquidCrystal_I2C::init() {
  Wire.begin();
  delay(50);
  expander(0);
  // Wake up in 8-bit mode three times, then switch to 4-bit.
  nibble(0x30); delayMicroseconds(4500);
  nibble(0x30); delayMicroseconds(4500);
  nibble(0x30); delayMicroseconds(150);
  nibble(0x20);
  command(0x28);   // 4-bit, 2 lines, 5×8 dots
  command(0x0C);   // display on, no cursor
  command(0x06);   // write left to right
  clear();
}

void LiquidCrystal_I2C::backlight() { light = 0x08; expander(0); }
void LiquidCrystal_I2C::noBacklight() { light = 0; expander(0); }
void LiquidCrystal_I2C::clear() { command(0x01); delay(2); }
void LiquidCrystal_I2C::home() { command(0x02); delay(2); }

void LiquidCrystal_I2C::setCursor(uint8_t col, uint8_t row) {
  static const uint8_t offsets[] = { 0x00, 0x40, 0x14, 0x54 };
  if (row >= rows) row = rows - 1;
  command(0x80 | (col + offsets[row]));
}

void LiquidCrystal_I2C::print(const char *s) { while (*s) write(*s++); }

void LiquidCrystal_I2C::print(unsigned long n) {
  char tmp[11];
  uint8_t i = 0;
  do { tmp[i++] = '0' + n % 10; n /= 10; } while (n);
  while (i) write(tmp[--i]);
}

void LiquidCrystal_I2C::print(long n) {
  if (n < 0) { write('-'); n = -n; }
  print((unsigned long)n);
}

void LiquidCrystal_I2C::print(double x, int digits) {
  if (x < 0) { write('-'); x = -x; }
  double r = 0.5;
  for (int i = 0; i < digits; i++) r /= 10;
  x += r;
  unsigned long whole = (unsigned long)x;
  print(whole);
  if (digits <= 0) return;
  write('.');
  double frac = x - whole;
  for (int i = 0; i < digits; i++) { frac *= 10; int d = (int)frac; write('0' + d); frac -= d; }
}
