// Emery Lab mini core (MIT): IRremote, NEC receive. See IRremote.h.
//
// The receiver's output is LOW while it sees infrared ("mark"), HIGH between.
// A NEC frame: 9 ms mark, 4.5 ms space, then 32 bits sent lowest bit first
// (address, ~address, command, ~command); each bit is a 0.56 ms mark followed
// by a 0.56 ms space (0) or a 1.69 ms space (1); a last 0.56 ms mark ends it.
// A held key sends, every 108 ms, a repeat: 9 ms mark, 2.25 ms space, mark.
// Each edge on the pin wakes the pin-change interrupt, which times it.
#include "IRremote.h"
#include <avr/io.h>
#include <avr/interrupt.h>

IRrecv IrReceiver;
static IRrecv *active = 0;

static bool near(unsigned long us, unsigned long want) { return us > want * 3 / 4 && us < want * 5 / 4; }

static volatile uint8_t *pcmsk(int pin) { return pin < 8 ? &PCMSK2 : pin < 14 ? &PCMSK0 : &PCMSK1; }
static uint8_t pcbit(int pin) { return 1 << (pin < 8 ? pin : pin < 14 ? pin - 8 : pin - 14); }
static uint8_t pcie(int pin) { return pin < 8 ? PCIE2 : pin < 14 ? PCIE0 : PCIE1; }

ISR(PCINT0_vect) { if (active) active->edge(); }
ISR(PCINT1_vect) { if (active) active->edge(); }
ISR(PCINT2_vect) { if (active) active->edge(); }

void IRrecv::begin(uint8_t p, bool ledFeedback, uint8_t fbPin) {
  pin = p;
  feedbackPin = ledFeedback ? (fbPin ? fbPin : 13) : -1;
  if (feedbackPin >= 0) pinMode(feedbackPin, OUTPUT);
  enableIRIn();
}

void IRrecv::enableIRIn() {
  if (pin < 0 || pin > 19) return;
  pinMode(pin, INPUT);
  uint8_t s = SREG; cli();
  active = this;
  stage = 0;
  ready = false;
  lastLevel = digitalRead(pin);
  lastEdge = micros();
  *pcmsk(pin) |= pcbit(pin);
  PCICR |= 1 << pcie(pin);
  SREG = s;
}

void IRrecv::stop() {
  if (pin < 0 || pin > 19) return;
  *pcmsk(pin) &= ~pcbit(pin);
  if (active == this) active = 0;
}

bool IRrecv::isIdle() { return stage == 0; }

void IRrecv::feedback(bool on) { if (feedbackPin >= 0) digitalWrite(feedbackPin, on); }

void IRrecv::edge() {
  bool level = digitalRead(pin);
  if (level == lastLevel) return; // another pin on the same port changed
  unsigned long now = micros(), us = now - lastEdge;
  lastEdge = now;
  bool wasMark = !lastLevel; // the part that just ended: LOW = mark
  lastLevel = level;
  if (ready) return; // the last result has not been read yet (call resume())
  feedback(!level);
  if (wasMark) {
    if (stage == 0 || stage == 1) {
      if (near(us, 9000)) stage = 2; // header mark done
      else stage = 0;
    } else if (stage == 3) {
      if (near(us, 560)) {
        if (bitCount == 32) { finish(false, bits); return; }
        stage = 4;
      } else stage = 0;
    } else if (stage == 5) {
      if (near(us, 560)) { finish(true, lastFrame); return; }
      stage = 0;
    } else stage = 0;
  } else {
    // A space ended (the pin fell: a mark begins).
    if (stage == 2) {
      if (near(us, 4500)) { stage = 3; bitCount = 0; bits = 0; }
      else if (near(us, 2250)) stage = 5;
      else stage = 0;
    } else if (stage == 4) {
      if (near(us, 560)) bitCount++, stage = 3;
      else if (near(us, 1690)) bits |= 1UL << bitCount++, stage = 3;
      else stage = 0;
    } else if (stage == 0 && us > 5000) stage = 1; // a long quiet gap, then a mark begins
    else stage = 1;
  }
}

void IRrecv::finish(bool repeat, uint32_t data) {
  stage = 0;
  feedback(false);
  if (!repeat) lastFrame = data;
  frame = data;
  repeatFrame = repeat;
  ready = true;
}

bool IRrecv::decode() {
  if (!ready) return false;
  uint8_t addr = frame & 0xff, naddr = (frame >> 8) & 0xff, cmd = (frame >> 16) & 0xff, ncmd = (frame >> 24) & 0xff;
  decodedIRData.protocol = NEC;
  decodedIRData.numberOfBits = repeatFrame ? 0 : 32;
  decodedIRData.flags = repeatFrame ? IRDATA_FLAGS_IS_REPEAT : 0;
  decodedIRData.decodedRawData = repeatFrame ? 0 : frame;
  // Extended NEC: a 16-bit address when the second byte is not the inverse of the first.
  decodedIRData.address = (uint8_t)~addr == naddr ? addr : (uint16_t)(addr | (naddr << 8));
  decodedIRData.command = (uint8_t)~cmd == ncmd ? cmd : (uint16_t)(cmd | (ncmd << 8));
  return true;
}

int IRrecv::decode(decode_results *r) {
  if (!ready) return 0;
  decode();
  r->decode_type = NEC;
  r->bits = repeatFrame ? 0 : 32;
  r->address = decodedIRData.address;
  r->command = decodedIRData.command;
  if (repeatFrame) r->value = REPEAT;
  else {
    // The old library put the first bit received at the top: the bits of the frame in reverse.
    unsigned long v = 0;
    for (uint8_t i = 0; i < 32; i++) v = (v << 1) | ((frame >> i) & 1);
    r->value = v;
  }
  return 1;
}

void IRrecv::resume() {
  uint8_t s = SREG; cli();
  ready = false;
  stage = 0;
  SREG = s;
}

const char *getProtocolString(decode_type_t p) { return p == NEC ? "NEC" : "UNKNOWN"; }

void IRrecv::printIRResultShort(SerialPort *out) {
  out->print("Protocol=");
  out->print(getProtocolString(decodedIRData.protocol));
  out->print(" Address=0x");
  out->print((unsigned long)decodedIRData.address, HEX);
  out->print(" Command=0x");
  out->print((unsigned long)decodedIRData.command, HEX);
  if (decodedIRData.flags & IRDATA_FLAGS_IS_REPEAT) out->print(" Repeat");
  else {
    out->print(" Raw-Data=0x");
    out->print((unsigned long)decodedIRData.decodedRawData, HEX);
    out->print(" 32 bits LSB first");
  }
  out->println();
}
