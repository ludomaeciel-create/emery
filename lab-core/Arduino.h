// Emery Lab mini core: the small part of the Arduino language the lab's ready
// projects use (pinMode, digitalWrite, digitalRead, delay, millis, analogWrite,
// Serial.print). Written for Emery (MIT); not the official Arduino core.
// Target: ATmega328P at 16 MHz, the chip on an Arduino Uno.
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <stdlib.h>
#include <math.h>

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
  void setTimeout(unsigned long ms) { timeout = ms; }
  unsigned long timeout = 1000;
  operator bool() { return true; }
  void write(char c);
  void print(const char *s);
  void print(long n);
  void print(int n) { print((long)n); }
  void print(unsigned long n);
  void print(char c) { write(c); }
  void print(double x, int digits = 2);
  void println(double x, int digits = 2) { print(x, digits); println(); }
  void println();
  void println(const char *s) { print(s); println(); }
  void println(long n) { print(n); println(); }
  void println(int n) { print((long)n); println(); }
  void println(unsigned long n) { print(n); println(); }
};
extern SerialPort Serial;

void setup();
void loop();
