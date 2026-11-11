// Emery Lab mini core: LedControl, for MAX7219 LED matrix and 7-segment
// modules (pins DIN, CLK, CS). Same functions as the popular Arduino library,
// so the same sketches work. Written for Emery from the MAX7219 datasheet
// (MIT); not the original library's code.
//
// Like the real chip, the display starts asleep: call shutdown(0, false).
#pragma once
#include "Arduino.h"

class LedControl {
public:
  /** Up to 8 chips in a chain (a "4 in 1" module is 4). */
  LedControl(int dataPin, int clkPin, int csPin, int numDevices = 1);
  int getDeviceCount() { return count; }
  /** true: asleep (dark), false: on. */
  void shutdown(int addr, bool status);
  /** How many rows (digits) are scanned, 0–7. */
  void setScanLimit(int addr, int limit);
  /** Brightness 0–15. */
  void setIntensity(int addr, int intensity);
  void clearDisplay(int addr);
  /** One dot: row 0–7 (top to bottom), column 0–7 (left to right). */
  void setLed(int addr, int row, int col, boolean state);
  /** A whole row: bit 7 is column 0 (left). */
  void setRow(int addr, int row, byte value);
  /** A whole column: bit 7 is row 0 (top). */
  void setColumn(int addr, int col, byte value);
  /** 7-segment modules: a hex digit 0–15 at position 0–7, with or without its dot. */
  void setDigit(int addr, int digit, byte value, boolean dp);
  /** 7-segment modules: a character (0–9, A–F, H, L, P, '-', '_', ' ', '.'). */
  void setChar(int addr, int digit, char value, boolean dp);

private:
  uint8_t din, clk, cs, count;
  uint8_t status[64]; // what each chip's 8 rows hold
  void send(int addr, uint8_t reg, uint8_t data);
};
