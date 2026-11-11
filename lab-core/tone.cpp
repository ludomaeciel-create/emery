// Emery Lab mini core (MIT): tone() and noTone(). In its own file so that it
// (and its timer 2 interrupt) is only built into programs that use tone():
// a sketch with its own ISR(TIMER2_COMPA_vect) still works, like on a real Uno.
#include "Arduino.h"
#include <avr/interrupt.h>
#include "lab_internal.h"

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
  labPwmOff(pin);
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
  if (tonePin < 20) *port(tonePin) &= ~pinbit(tonePin);
  tonePin = 255;
}

