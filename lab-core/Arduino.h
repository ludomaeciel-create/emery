// Emery Lab mini core: the Arduino language as students use it (pinMode,
// digitalWrite, digitalRead, delay, millis, analogWrite, Serial, String…).
// Written for Emery (MIT); not the official Arduino core.
// Target: ATmega328P at 16 MHz, the chip on an Arduino Uno.
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include <ctype.h>
#include <avr/io.h>
#include <avr/interrupt.h>
#include <avr/pgmspace.h>
#include "WString.h"

#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define LED_BUILTIN 13
#define A0 14
#define A1 15
#define A2 16
#define A3 17
#define A4 18
#define A5 19

// The small helpers every Arduino sketch expects (same as the real core).
#define PI 3.1415926535897932384626433832795
#define HALF_PI 1.5707963267948966192313216916398
#define TWO_PI 6.283185307179586476925286766559
#undef abs
#define abs(x) ((x) > 0 ? (x) : -(x))
#define min(a, b) ((a) < (b) ? (a) : (b))
#define max(a, b) ((a) > (b) ? (a) : (b))
#define constrain(x, lo, hi) ((x) < (lo) ? (lo) : ((x) > (hi) ? (hi) : (x)))
#define sq(x) ((x) * (x))
#define radians(deg) ((deg) * 0.017453292519943295)
#define degrees(rad) ((rad) * 57.295779513082320876)
#define bitRead(value, bit) (((value) >> (bit)) & 0x01)
#define bitSet(value, bit) ((value) |= (1UL << (bit)))
#define bitClear(value, bit) ((value) &= ~(1UL << (bit)))
#define bitWrite(value, bit, b) ((b) ? bitSet(value, bit) : bitClear(value, bit))
#define bit(b) (1UL << (b))
#define lowByte(w) ((uint8_t)((w) & 0xff))
#define highByte(w) ((uint8_t)((w) >> 8))
#define LSBFIRST 0
#define MSBFIRST 1
// Number bases for print (Serial.print(255, HEX) → ff).
#define DEC 10
#define HEX 16
#define OCT 8
#define BIN 2
// F("text"): on the real Uno the text stays in flash memory; here it is the text itself.
#define F(s) (s)
typedef unsigned int word;
#define bitToggle(value, bit) ((value) ^= (1UL << (bit)))

// Is this character a digit, a letter…? (the Arduino names for <ctype.h>)
inline bool isDigit(int c) { return isdigit(c); }
inline bool isAlpha(int c) { return isalpha(c); }
inline bool isAlphaNumeric(int c) { return isalnum(c); }
inline bool isSpace(int c) { return isspace(c); }
inline bool isWhitespace(int c) { return c == ' ' || c == '\t'; }
inline bool isUpperCase(int c) { return isupper(c); }
inline bool isLowerCase(int c) { return islower(c); }
inline bool isPunct(int c) { return ispunct(c); }
inline bool isHexadecimalDigit(int c) { return isxdigit(c); }
inline bool isControl(int c) { return iscntrl(c); }
inline bool isPrintable(int c) { return isprint(c); }
inline bool isAscii(int c) { return c >= 0 && c < 128; }

typedef uint8_t byte;
typedef bool boolean;

void pinMode(uint8_t pin, uint8_t mode);
void digitalWrite(uint8_t pin, uint8_t value);
int digitalRead(uint8_t pin);
void analogWrite(uint8_t pin, int value);
int analogRead(uint8_t pin);
unsigned long millis();
unsigned long micros();
unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout = 1000000UL);
void delay(unsigned long ms);
void delayMicroseconds(unsigned int us);
long map(long x, long inMin, long inMax, long outMin, long outMax);
long random(long max);
long random(long min, long max);
void randomSeed(unsigned long newSeed);
// A square wave of `freq` Hz on `pin` (a passive buzzer), for `duration` ms or until noTone().
// Like the Uno it uses timer 2, so PWM on pins 3 and 11 stops while a tone plays.
void tone(uint8_t pin, unsigned int freq, unsigned long duration = 0);
void noTone(uint8_t pin);
// Interrupts: run `isr` the moment pin 2 (interrupt 0) or pin 3 (interrupt 1)
// changes, like the Uno. Modes: LOW, CHANGE, FALLING, RISING.
#define CHANGE 1
#define FALLING 2
#define RISING 3
#define digitalPinToInterrupt(p) ((p) == 2 ? 0 : (p) == 3 ? 1 : -1)
#define NOT_AN_INTERRUPT -1
void attachInterrupt(int8_t interruptNum, void (*isr)(), int mode);
void detachInterrupt(int8_t interruptNum);
#define interrupts() __asm__ __volatile__("sei" ::: "memory")
#define noInterrupts() __asm__ __volatile__("cli" ::: "memory")
// A byte out (or in) one bit at a time, with a clock pulse per bit (shift registers like the 74HC595).
void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val);
uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder);

class SerialPort {
public:
  void begin(unsigned long baud);
  /** Bytes typed in the serial monitor and not read yet (up to 64 are kept). */
  int available();
  /** The next byte typed, or -1 if there is none. */
  int read();
  int peek();
  /** Reads a whole number from what was typed (waits up to 1 s for it), 0 if none. */
  long parseInt();
  /** Reads into `buf` until `end` or `len` bytes (waits up to 1 s); returns the count. */
  size_t readBytesUntil(char end, char *buf, size_t len);
  size_t readBytes(char *buf, size_t len);
  /** Reads a decimal number (like 3.75) from what was typed, 0 if none. */
  float parseFloat();
  /** Everything typed, until nothing more comes for the timeout (1 s). */
  String readString();
  /** What was typed up to `end` (not included), or until the timeout. */
  String readStringUntil(char end);
  /** Waits for `target` in what is typed; true if it came before the timeout. */
  bool find(const char *target);
  void flush() {}
  void end() {}
  void setTimeout(unsigned long ms) { timeout = ms; }
  unsigned long timeout = 1000;
  operator bool() { return true; }
  void write(char c);
  void write(const char *s) { print(s); }
  void write(const uint8_t *b, size_t n) { while (n--) write((char)*b++); }
  void print(const char *s);
  void print(const String &s) { print(s.c_str()); }
  // A number in base 10, or in the base given: print(n, HEX), print(n, BIN).
  void print(long n, int base = DEC);
  void print(unsigned long n, int base = DEC);
  void print(int n, int base = DEC) { if (base == DEC) print((long)n, base); else print((unsigned long)(unsigned int)n, base); }
  void print(unsigned int n, int base = DEC) { print((unsigned long)n, base); }
  // A byte prints as a number (print(char) prints the character).
  void print(unsigned char n, int base = DEC) { print((unsigned long)n, base); }
  void print(char c) { write(c); }
  void print(bool b) { print((long)b); }
  void print(double x, int digits = 2);
  void println(double x, int digits = 2) { print(x, digits); println(); }
  void println();
  void println(const char *s) { print(s); println(); }
  void println(const String &s) { print(s); println(); }
  void println(char c) { write(c); println(); }
  void println(bool b) { print(b); println(); }
  void println(long n, int base = DEC) { print(n, base); println(); }
  void println(int n, int base = DEC) { print(n, base); println(); }
  void println(unsigned long n, int base = DEC) { print(n, base); println(); }
  void println(unsigned int n, int base = DEC) { print(n, base); println(); }
  void println(unsigned char n, int base = DEC) { print(n, base); println(); }
};
extern SerialPort Serial;

void setup();
void loop();
