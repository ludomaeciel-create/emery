// Emery Lab mini core (MIT): attachInterrupt / detachInterrupt. In its own
// file so that INT0/INT1 are only taken by programs that call attachInterrupt:
// a sketch with its own ISR(INT0_vect) still works, like on a real Uno.
#include "Arduino.h"
#include <avr/interrupt.h>

// External interrupts INT0 (pin 2) and INT1 (pin 3).
static void (*volatile intFn[2])() = {0, 0};
ISR(INT0_vect) { if (intFn[0]) intFn[0](); }
ISR(INT1_vect) { if (intFn[1]) intFn[1](); }
void attachInterrupt(int8_t n, void (*isr)(), int mode) {
  if (n < 0 || n > 1) return;
  // EICRA: 2 bits per interrupt: 00 LOW, 01 CHANGE, 10 FALLING, 11 RISING (same order as the modes).
  uint8_t s = SREG; cli();
  intFn[n] = isr;
  EICRA = (EICRA & ~(3 << (n * 2))) | ((mode & 3) << (n * 2));
  EIFR = 1 << n;   // forget an old edge
  EIMSK |= 1 << n;
  SREG = s;
}
void detachInterrupt(int8_t n) {
  if (n < 0 || n > 1) return;
  EIMSK &= ~(1 << n);
  intFn[n] = 0;
}

