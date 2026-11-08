// Servo pulses from Timer 1 (prescaler 8: one tick = 0.5 µs). One pulse per
// attached servo in turn, then a wait until 20 ms have passed. Emery (MIT).
#include "Servo.h"
#include <avr/io.h>
#include <avr/interrupt.h>

#define MAX_SERVOS 8
#define MIN_US 544
#define MAX_US 2400

static struct { uint8_t pin; uint16_t ticks; bool on; } servos[MAX_SERVOS];
static uint8_t servoCount = 0;
static volatile int8_t current = -1;

ISR(TIMER1_COMPA_vect) {
  if (current < 0) TCNT1 = 0;
  else if (current < servoCount && servos[current].on) digitalWrite(servos[current].pin, LOW);
  current++;
  if (current < servoCount) {
    if (servos[current].on) digitalWrite(servos[current].pin, HIGH);
    OCR1A = TCNT1 + servos[current].ticks;
  } else {
    OCR1A = (TCNT1 + 8 < 40000u) ? 40000u : TCNT1 + 8;
    current = -1;
  }
}

uint8_t Servo::attach(int pin) {
  if (index < 0) {
    if (servoCount >= MAX_SERVOS) return 0;
    index = servoCount++;
    servos[index].ticks = 1500 * 2;
  }
  servos[index].pin = pin;
  servos[index].on = true;
  pinMode(pin, OUTPUT);
  if (!(TIMSK1 & (1 << OCIE1A))) {
    TCCR1A = 0;
    TCCR1B = (1 << CS11);
    TCNT1 = 0;
    OCR1A = 100;
    TIFR1 = (1 << OCF1A);
    TIMSK1 |= (1 << OCIE1A);
    sei();
  }
  return index;
}

uint8_t Servo::attach(int pin, int minUs, int maxUs) {
  lo = minUs < MIN_US ? MIN_US : minUs;
  hi = maxUs > MAX_US ? MAX_US : maxUs;
  return attach(pin);
}

void Servo::detach() {
  if (index >= 0) servos[index].on = false;
}

void Servo::writeMicroseconds(int us) {
  if (index < 0) return;
  if (us < MIN_US) us = MIN_US;
  if (us > MAX_US) us = MAX_US;
  uint8_t s = SREG;
  cli();
  servos[index].ticks = us * 2;
  SREG = s;
}

void Servo::write(int angle) {
  if (angle < 0) angle = 0;
  if (angle > 180) angle = 180;
  writeMicroseconds(lo + (long)(hi - lo) * angle / 180);
}

int Servo::read() {
  if (index < 0) return 0;
  return (long)(servos[index].ticks / 2 - lo) * 180 / (hi - lo);
}

bool Servo::attached() { return index >= 0 && servos[index].on; }
