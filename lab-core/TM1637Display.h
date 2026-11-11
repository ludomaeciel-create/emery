// Emery Lab mini core: TM1637Display, for the 4-digit 7-segment module with a
// TM1637 chip (pins CLK and DIO). Same functions as the popular Arduino
// library, so the same sketches work. Written for Emery from the TM1637
// datasheet (MIT); not the original library's code.
#pragma once
#include "Arduino.h"

// Segment bits: A is the top, then clockwise B C D E F, G the middle, DP the dot.
#define SEG_A 0b00000001
#define SEG_B 0b00000010
#define SEG_C 0b00000100
#define SEG_D 0b00001000
#define SEG_E 0b00010000
#define SEG_F 0b00100000
#define SEG_G 0b01000000
#define SEG_DP 0b10000000

#define DEFAULT_BIT_DELAY 100

class TM1637Display {
public:
  TM1637Display(uint8_t pinClk, uint8_t pinDIO, unsigned int bitDelay = DEFAULT_BIT_DELAY);
  /** 0 (dim) to 7 (bright); takes effect with the next thing shown. */
  void setBrightness(uint8_t brightness, bool on = true);
  /** Raw segments for `length` digits starting at `pos` (0 = left). */
  void setSegments(const uint8_t segments[], uint8_t length = 4, uint8_t pos = 0);
  void clear();
  void showNumberDec(int num, bool leading_zero = false, uint8_t length = 4, uint8_t pos = 0);
  /** `dots`: bit 7 lights the first digit's dot, bit 6 the second's (the colon on clock displays)… */
  void showNumberDecEx(int num, uint8_t dots = 0, bool leading_zero = false, uint8_t length = 4, uint8_t pos = 0);
  void showNumberHexEx(uint16_t num, uint8_t dots = 0, bool leading_zero = false, uint8_t length = 4, uint8_t pos = 0);
  /** The segments of 0–15 (0–9, A–F). */
  static uint8_t encodeDigit(uint8_t digit);

private:
  uint8_t clk, dio, brightness;
  unsigned int bitDelay;
  void start();
  void stop();
  void writeByte(uint8_t b);
  void showDots(uint8_t dots, uint8_t *digits);
  void showNumberBase(int num, uint8_t dots, bool leading_zero, uint8_t length, uint8_t pos, uint8_t base);
};
