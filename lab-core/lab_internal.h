// Emery Lab mini core (MIT): small helpers shared by the core's files (not for sketches).
#pragma once
#include <avr/io.h>

// Uno pins: D0–7 = PORTD, D8–13 = PORTB 0–5, A0–A5 (14–19) = PORTC.
static inline volatile uint8_t *ddr(uint8_t pin) { return pin < 8 ? &DDRD : pin < 14 ? &DDRB : &DDRC; }
static inline volatile uint8_t *port(uint8_t pin) { return pin < 8 ? &PORTD : pin < 14 ? &PORTB : &PORTC; }
static inline volatile uint8_t *inp(uint8_t pin) { return pin < 8 ? &PIND : pin < 14 ? &PINB : &PINC; }
static inline uint8_t pinbit(uint8_t pin) { return 1 << (pin < 8 ? pin : pin < 14 ? pin - 8 : pin - 14); }
/** Disconnect a pin from its PWM timer (in core.cpp). */
void labPwmOff(uint8_t pin);
