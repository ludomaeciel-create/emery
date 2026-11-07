// Emery Lab mini core: LiquidCrystal_I2C for a 16×2 HD44780 screen on a
// PCF8574 backpack (address 0x27): init, backlight, clear, setCursor, print.
// Same use as the popular Arduino library. Written for Emery (MIT).
#pragma once
#include "Arduino.h"
#include "Wire.h"

class LiquidCrystal_I2C {
public:
  LiquidCrystal_I2C(uint8_t addr, uint8_t cols, uint8_t rows) : addr(addr), cols(cols), rows(rows) {}
  void init();
  void begin() { init(); }
  void backlight();
  void noBacklight();
  void clear();
  void home();
  void setCursor(uint8_t col, uint8_t row);
  void print(const char *s);
  void print(long n);
  void print(int n) { print((long)n); }
  void print(unsigned long n);
  void print(double x, int digits = 1);
  void print(char c) { write(c); }
  void write(uint8_t c);
private:
  void command(uint8_t c);
  void send(uint8_t value, uint8_t mode);
  void nibble(uint8_t bits);
  void expander(uint8_t data);
  uint8_t addr, cols, rows;
  uint8_t light = 0x08;
};
