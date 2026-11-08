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

class SerialPort {
public:
  void begin(unsigned long baud);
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
