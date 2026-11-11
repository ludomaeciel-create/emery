// Emery Lab mini core: Print, the printing every output shares (Serial, the
// LCD, the OLED…): numbers in any base, decimals, text, String, println.
// Like the real core, a class only says how to send one byte (write).
// Written for Emery (MIT); not the Arduino code.
#pragma once
#include <stdint.h>
#include <stddef.h>
#include "WString.h"

#define DEC 10
#define HEX 16
#define OCT 8
#define BIN 2

class Print {
public:
  virtual size_t write(uint8_t c) = 0;
  virtual size_t write(const uint8_t *buf, size_t n) {
    size_t sent = 0;
    while (n--) sent += write(*buf++);
    return sent;
  }
  size_t write(const char *s) { return s ? write((const uint8_t *)s, strlen_(s)) : 0; }
  size_t write(const char *buf, size_t n) { return write((const uint8_t *)buf, n); }

  size_t print(const char *s) { return write(s); }
  size_t print(const String &s) { return write(s.c_str(), s.length()); }
  size_t print(char c) { return write((uint8_t)c); }
  // A byte prints as a number (print(char) prints the character).
  size_t print(unsigned char n, int base = DEC) { return print((unsigned long)n, base); }
  size_t print(int n, int base = DEC) { return base == DEC ? print((long)n, base) : print((unsigned long)(unsigned int)n, base); }
  size_t print(unsigned int n, int base = DEC) { return print((unsigned long)n, base); }
  // Like the Arduino core: a minus sign only in base 10 (in HEX, -1 prints FFFFFFFF).
  size_t print(long n, int base = DEC);
  size_t print(unsigned long n, int base = DEC);
  size_t print(double x, int digits = 2);

  size_t println() { return write((uint8_t)'\r') + write((uint8_t)'\n'); }
  size_t println(const char *s) { return print(s) + println(); }
  size_t println(const String &s) { return print(s) + println(); }
  size_t println(char c) { return print(c) + println(); }
  size_t println(unsigned char n, int base = DEC) { return print(n, base) + println(); }
  size_t println(int n, int base = DEC) { return print(n, base) + println(); }
  size_t println(unsigned int n, int base = DEC) { return print(n, base) + println(); }
  size_t println(long n, int base = DEC) { return print(n, base) + println(); }
  size_t println(unsigned long n, int base = DEC) { return print(n, base) + println(); }
  size_t println(double x, int digits = 2) { return print(x, digits) + println(); }

private:
  static size_t strlen_(const char *s) { size_t n = 0; while (s[n]) n++; return n; }
};
