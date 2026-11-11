// Emery Lab mini core (MIT): Print. See Print.h.
#include "Print.h"

size_t Print::print(unsigned long n, int base) {
  if (base < 2 || base > 36) base = 10;
  char buf[33];
  uint8_t i = 0;
  do {
    uint8_t d = n % base;
    buf[i++] = d < 10 ? '0' + d : 'A' + d - 10;
    n /= base;
  } while (n);
  size_t sent = 0;
  while (i) sent += write((uint8_t)buf[--i]);
  return sent;
}

size_t Print::print(long n, int base) {
  if (base == 10 && n < 0) return write((uint8_t)'-') + print((unsigned long)(-n), 10);
  return print((unsigned long)n, base);
}

size_t Print::print(double x, int digits) {
  if (x != x) return print("nan");
  if (x > 4294967040.0 || x < -4294967040.0) return print("ovf");
  size_t sent = 0;
  if (x < 0) {
    sent += write((uint8_t)'-');
    x = -x;
  }
  double r = 0.5;
  for (int i = 0; i < digits; i++) r /= 10;
  x += r;
  unsigned long whole = (unsigned long)x;
  sent += print(whole);
  if (digits <= 0) return sent;
  sent += write((uint8_t)'.');
  double frac = x - whole;
  for (int i = 0; i < digits; i++) {
    frac *= 10;
    int d = (int)frac;
    sent += write((uint8_t)('0' + d));
    frac -= d;
  }
  return sent;
}
