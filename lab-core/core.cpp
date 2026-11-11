// Emery Lab mini core (MIT). See Arduino.h.
#include "Arduino.h"
#include <avr/io.h>
#include <avr/interrupt.h>

static volatile unsigned long ms_count = 0;
static volatile uint8_t ms_frac = 0;
static volatile unsigned long ovf_count = 0;

// Timer0, prescaler 64: one overflow every 1.024 ms at 16 MHz (like the Uno).
ISR(TIMER0_OVF_vect) {
  unsigned long m = ms_count;
  uint8_t f = ms_frac + 3; // 24 us per overflow, counted in units of 8 us
  m += 1;
  if (f >= 125) { f -= 125; m += 1; }
  ms_frac = f;
  ms_count = m;
  ovf_count++;
}

unsigned long millis() {
  uint8_t s = SREG; cli();
  unsigned long m = ms_count;
  SREG = s;
  return m;
}

// Microseconds: timer0 overflows × 256 ticks + the current tick, 4 µs each.
unsigned long micros() {
  uint8_t s = SREG; cli();
  unsigned long m = ovf_count;
  uint8_t t = TCNT0;
  if ((TIFR0 & (1 << TOV0)) && t < 255) m++; // an overflow is waiting to be counted
  SREG = s;
  return ((m << 8) + t) * 4UL;
}

// How long `pin` stays at `state`, in µs; 0 if nothing comes within `timeout` µs.
unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout) {
  unsigned long start = micros();
  while (digitalRead(pin) == state) if (micros() - start > timeout) return 0;
  while (digitalRead(pin) != state) if (micros() - start > timeout) return 0;
  unsigned long rise = micros();
  while (digitalRead(pin) == state) if (micros() - start > timeout) return 0;
  return micros() - rise;
}

void delay(unsigned long ms) {
  unsigned long start = millis();
  while (millis() - start < ms) {}
}

void delayMicroseconds(unsigned int us) {
  unsigned long start = micros();
  while (micros() - start < us) {}
}

static volatile uint8_t *ddr(uint8_t pin) { return pin < 8 ? &DDRD : pin < 14 ? &DDRB : &DDRC; }
static volatile uint8_t *port(uint8_t pin) { return pin < 8 ? &PORTD : pin < 14 ? &PORTB : &PORTC; }
static volatile uint8_t *inp(uint8_t pin) { return pin < 8 ? &PIND : pin < 14 ? &PINB : &PINC; }
static uint8_t pinbit(uint8_t pin) { return 1 << (pin < 8 ? pin : pin < 14 ? pin - 8 : pin - 14); }

void pinMode(uint8_t pin, uint8_t mode) {
  if (pin > 19) return;
  if (mode == OUTPUT) *ddr(pin) |= pinbit(pin);
  else { *ddr(pin) &= ~pinbit(pin); if (mode == INPUT_PULLUP) *port(pin) |= pinbit(pin); else *port(pin) &= ~pinbit(pin); }
}

// Disconnect a pin from its PWM timer (digitalWrite after analogWrite).
static void pwmOff(uint8_t pin) {
  switch (pin) {
    case 6: TCCR0A &= ~(1 << COM0A1); break;
    case 5: TCCR0A &= ~(1 << COM0B1); break;
    case 9: TCCR1A &= ~(1 << COM1A1); break;
    case 10: TCCR1A &= ~(1 << COM1B1); break;
    case 11: TCCR2A &= ~(1 << COM2A1); break;
    case 3: TCCR2A &= ~(1 << COM2B1); break;
  }
}

void digitalWrite(uint8_t pin, uint8_t value) {
  if (pin > 19) return;
  pwmOff(pin);
  if (value) *port(pin) |= pinbit(pin); else *port(pin) &= ~pinbit(pin);
}

int digitalRead(uint8_t pin) {
  if (pin > 19) return LOW;
  return (*inp(pin) & pinbit(pin)) ? HIGH : LOW;
}

// PWM like the Arduino Uno: pins 5 and 6 on timer 0 (fast, ~980 Hz), 9 and 10
// on timer 1 and 3 and 11 on timer 2 (phase-correct, ~490 Hz). The pin is
// HIGH for value/255 of the time. Other pins: on above half.
void analogWrite(uint8_t pin, int value) {
  pinMode(pin, OUTPUT);
  if (value <= 0) { digitalWrite(pin, LOW); return; }
  if (value >= 255) { digitalWrite(pin, HIGH); return; }
  switch (pin) {
    case 6: TCCR0A |= (1 << COM0A1); OCR0A = value; break;
    case 5: TCCR0A |= (1 << COM0B1); OCR0B = value; break;
    case 9: case 10:
      if (!(TCCR1B & 7)) { TCCR1A = (1 << WGM10); TCCR1B = (1 << CS11) | (1 << CS10); }
      if (pin == 9) { TCCR1A |= (1 << COM1A1); OCR1A = value; } else { TCCR1A |= (1 << COM1B1); OCR1B = value; }
      break;
    case 3: case 11:
      if (!(TCCR2B & 7)) { TCCR2A = (1 << WGM20); TCCR2B = (1 << CS22); }
      if (pin == 11) { TCCR2A |= (1 << COM2A1); OCR2A = value; } else { TCCR2A |= (1 << COM2B1); OCR2B = value; }
      break;
    default: digitalWrite(pin, value >= 128 ? HIGH : LOW);
  }
}

// 10-bit reading (0–1023) of A0–A5 against the 5 V supply.
int analogRead(uint8_t pin) {
  uint8_t ch = pin >= 14 ? pin - 14 : pin;
  ADMUX = (1 << REFS0) | (ch & 7);
  ADCSRA = (1 << ADEN) | (1 << ADSC) | 7; // enable, start, clock / 128
  while (ADCSRA & (1 << ADSC)) {}
  uint8_t lo = ADCL;
  uint8_t hi = ADCH;
  return (hi << 8) | lo;
}

long map(long x, long inMin, long inMax, long outMin, long outMax) {
  return (x - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
}

static unsigned long seed = 12345;
long random(long max) { seed = seed * 1103515245UL + 12345UL; return max > 0 ? (long)((seed >> 8) % (unsigned long)max) : 0; }
long random(long lo, long hi) { return lo + random(hi - lo); }
void randomSeed(unsigned long newSeed) { if (newSeed) seed = newSeed; }

// ─── tone(): timer 2 in CTC mode toggles the pin, like the Uno's core ─────────
static volatile uint8_t *tonePort;
static volatile uint8_t toneMask;
static volatile long toneToggles;
static uint8_t tonePin = 255;

ISR(TIMER2_COMPA_vect) {
  if (toneToggles != 0) {
    *tonePort ^= toneMask;
    if (toneToggles > 0) toneToggles--;
  } else {
    TIMSK2 = 0;
    *tonePort &= ~toneMask;
    tonePin = 255;
  }
}

void tone(uint8_t pin, unsigned int freq, unsigned long duration) {
  if (pin > 19) return;
  if (freq == 0) { noTone(pin); return; }
  if (tonePin < 20 && tonePin != pin) noTone(tonePin);
  pinMode(pin, OUTPUT);
  pwmOff(pin);
  static const uint16_t pres[7] = {1, 8, 32, 64, 128, 256, 1024};
  uint8_t cs = 0;
  unsigned long ocr = 0;
  for (; cs < 7; cs++) {
    ocr = 16000000UL / 2UL / pres[cs] / freq - 1;
    if (ocr < 256) break;
  }
  if (cs == 7) { cs = 6; ocr = 255; }
  uint8_t s = SREG; cli();
  toneToggles = duration ? (long)(2UL * freq * duration / 1000UL) : -1;
  tonePort = port(pin);
  toneMask = pinbit(pin);
  tonePin = pin;
  TCCR2A = 1 << WGM21;
  TCCR2B = cs + 1;
  OCR2A = ocr;
  TCNT2 = 0;
  TIMSK2 = 1 << OCIE2A;
  SREG = s;
}

void noTone(uint8_t pin) {
  (void)pin;
  TIMSK2 = 0;
  TCCR2A = 0;
  TCCR2B = 0;
  if (tonePin < 20) *port(tonePin) &= ~bit(tonePin);
  tonePin = 255;
}

// ─── Serial: what is typed in the serial monitor arrives here, byte by byte ──
static volatile uint8_t rxBuf[64];
static volatile uint8_t rxHead = 0, rxTail = 0;

ISR(USART_RX_vect) {
  uint8_t c = UDR0;
  uint8_t next = (rxHead + 1) & 63;
  if (next != rxTail) { rxBuf[rxHead] = c; rxHead = next; }
}

int SerialPort::available() { return (rxHead - rxTail) & 63; }
int SerialPort::peek() { return rxHead == rxTail ? -1 : rxBuf[rxTail]; }
int SerialPort::read() {
  if (rxHead == rxTail) return -1;
  uint8_t c = rxBuf[rxTail];
  rxTail = (rxTail + 1) & 63;
  return c;
}

// Wait up to `timeout` ms for the next byte.
static int timedRead(unsigned long timeout) {
  unsigned long start = millis();
  while (millis() - start < timeout) { int c = Serial.read(); if (c >= 0) return c; }
  return -1;
}
static int timedPeek(unsigned long timeout) {
  unsigned long start = millis();
  while (millis() - start < timeout) { int c = Serial.peek(); if (c >= 0) return c; }
  return -1;
}

long SerialPort::parseInt() {
  int c;
  // Skip whatever is not a digit or a minus sign.
  while ((c = timedPeek(timeout)) >= 0 && c != '-' && (c < '0' || c > '9')) read();
  if (c < 0) return 0;
  bool neg = false;
  long n = 0;
  if (c == '-') { neg = true; read(); }
  while ((c = timedPeek(timeout)) >= '0' && c <= '9') { n = n * 10 + (c - '0'); read(); }
  return neg ? -n : n;
}

size_t SerialPort::readBytesUntil(char end, char *buf, size_t len) {
  size_t n = 0;
  while (n < len) {
    int c = timedRead(timeout);
    if (c < 0 || c == end) break;
    buf[n++] = (char)c;
  }
  return n;
}

size_t SerialPort::readBytes(char *buf, size_t len) {
  size_t n = 0;
  while (n < len) {
    int c = timedRead(timeout);
    if (c < 0) break;
    buf[n++] = (char)c;
  }
  return n;
}

float SerialPort::parseFloat() {
  int c;
  while ((c = timedPeek(timeout)) >= 0 && c != '-' && c != '.' && (c < '0' || c > '9')) read();
  if (c < 0) return 0;
  bool neg = false, frac = false;
  float n = 0, scale = 1;
  if (c == '-') { neg = true; read(); }
  while ((c = timedPeek(timeout)) >= 0 && ((c >= '0' && c <= '9') || (c == '.' && !frac))) {
    read();
    if (c == '.') { frac = true; continue; }
    if (frac) { scale /= 10; n += (c - '0') * scale; }
    else n = n * 10 + (c - '0');
  }
  return neg ? -n : n;
}

String SerialPort::readString() {
  String s;
  int c;
  while ((c = timedRead(timeout)) >= 0) s += (char)c;
  return s;
}

String SerialPort::readStringUntil(char end) {
  String s;
  int c;
  while ((c = timedRead(timeout)) >= 0 && c != end) s += (char)c;
  return s;
}

bool SerialPort::find(const char *target) {
  size_t n = strlen(target), at = 0;
  if (!n) return true;
  int c;
  while ((c = timedRead(timeout)) >= 0) {
    at = (c == target[at]) ? at + 1 : (c == target[0] ? 1 : 0);
    if (at == n) return true;
  }
  return false;
}

SerialPort Serial;
void SerialPort::begin(unsigned long baud) {
  uint16_t ubrr = (uint16_t)(16000000UL / 8UL / baud - 1);
  UCSR0A = 1 << U2X0;
  UBRR0H = ubrr >> 8; UBRR0L = ubrr & 0xff;
  UCSR0B = (1 << TXEN0) | (1 << RXEN0) | (1 << RXCIE0);
  UCSR0C = (1 << UCSZ01) | (1 << UCSZ00);
}
void SerialPort::write(char c) { while (!(UCSR0A & (1 << UDRE0))) {} UDR0 = c; }
void SerialPort::print(const char *s) { while (*s) write(*s++); }
void SerialPort::print(unsigned long n, int base) {
  if (base < 2 || base > 36) base = 10;
  char buf[33]; uint8_t i = 0;
  do { uint8_t d = n % base; buf[i++] = d < 10 ? '0' + d : 'A' + d - 10; n /= base; } while (n);
  while (i) write(buf[--i]);
}
// Like the Arduino core: a minus sign only in base 10 (in HEX, -1 prints FFFFFFFF).
void SerialPort::print(long n, int base) {
  if (base == 10 && n < 0) { write('-'); print((unsigned long)(-n), 10); }
  else print((unsigned long)n, base);
}
void SerialPort::print(double x, int digits) {
  if (x != x) { print("nan"); return; }
  if (x > 4294967040.0 || x < -4294967040.0) { print("ovf"); return; }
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
void SerialPort::println() { write('\r'); write('\n'); }

int main() {
  TCCR0A = (1 << WGM01) | (1 << WGM00); // fast PWM (overflows every 256 ticks, as before)
  TCCR0B = (1 << CS01) | (1 << CS00);   // prescaler 64
  TIMSK0 = 1 << TOIE0;
  sei();
  setup();
  for (;;) loop();
}

// Send a byte one bit at a time: data on `dataPin`, a pulse on `clockPin` for each bit (like the Arduino core).
void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val) {
  for (uint8_t i = 0; i < 8; i++) {
    if (bitOrder == LSBFIRST) digitalWrite(dataPin, val & 1), val >>= 1;
    else digitalWrite(dataPin, (val & 128) != 0), val <<= 1;
    digitalWrite(clockPin, HIGH);
    digitalWrite(clockPin, LOW);
  }
}

uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder) {
  uint8_t value = 0;
  for (uint8_t i = 0; i < 8; i++) {
    digitalWrite(clockPin, HIGH);
    if (bitOrder == LSBFIRST) value |= digitalRead(dataPin) << i;
    else value |= digitalRead(dataPin) << (7 - i);
    digitalWrite(clockPin, LOW);
  }
  return value;
}
