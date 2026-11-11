// Emery Lab mini core: IRremote, for infrared receivers (the VS1838B / KY-022
// in most kits) and the NEC remotes that come with them. Both ways of using it
// that tutorials show work:
//   new:  IrReceiver.begin(pin); if (IrReceiver.decode()) { IrReceiver.decodedIRData.command … IrReceiver.resume(); }
//   old:  IRrecv irrecv(pin); decode_results results; irrecv.enableIRIn();
//         if (irrecv.decode(&results)) { Serial.println(results.value, HEX); irrecv.resume(); }
// Values are the real library's: the kit remote's CH- is command 0x45, or
// FFA25D in the old way; a held key repeats (old: FFFFFFFF).
// Written for Emery (MIT); not the original library's code. NEC protocol only.
#pragma once
#include "Arduino.h"

#define ENABLE_LED_FEEDBACK true
#define DISABLE_LED_FEEDBACK false
#define USE_DEFAULT_FEEDBACK_LED_PIN 0
#define IRDATA_FLAGS_IS_REPEAT 0x01
#define IRDATA_FLAGS_WAS_OVERFLOW 0x40
#define REPEAT 0xFFFFFFFF

enum decode_type_t { UNKNOWN = 0, NEC = 8 };

// The old way's result.
struct decode_results {
  decode_type_t decode_type;
  unsigned long value;
  int bits;
  unsigned int address;
  unsigned int command;
};

// The new way's result.
struct IRData {
  decode_type_t protocol;
  uint16_t address;
  uint16_t command;
  uint8_t numberOfBits;
  uint8_t flags;
  uint32_t decodedRawData;
};

class IRrecv {
public:
  IRrecv() {}
  explicit IRrecv(int pin) : pin(pin) {}
  IRrecv(int pin, int feedbackPin) : pin(pin), feedbackPin(feedbackPin) {}
  // New way.
  void begin(uint8_t pin, bool ledFeedback = false, uint8_t feedbackPin = USE_DEFAULT_FEEDBACK_LED_PIN);
  bool decode();
  IRData decodedIRData;
  void printIRResultShort(class SerialPort *out);
  void printIRResultMinimal(class SerialPort *out) { printIRResultShort(out); }
  void start() { enableIRIn(); }
  void stop();
  bool isIdle();
  // Old way.
  void enableIRIn();
  void disableIRIn() { stop(); }
  int decode(decode_results *results);
  void blink13(int on) { feedbackPin = on ? 13 : -1; if (on) pinMode(13, OUTPUT); }
  void resume();

  // Used by the pin-change interrupt.
  void edge();

private:
  int pin = -1;
  int feedbackPin = -1;
  // Decoder: where we are in a NEC frame.
  uint8_t stage = 0; // 0 idle, 1 header mark, 2 header space, 3 bit mark, 4 bit space, 5 repeat end
  uint8_t bitCount = 0;
  uint32_t bits = 0;
  unsigned long lastEdge = 0;
  bool lastLevel = true;
  volatile bool ready = false;
  volatile bool repeatFrame = false;
  uint32_t frame = 0;     // last complete frame (LSB first, as sent)
  uint32_t lastFrame = 0; // for repeats
  void finish(bool repeat, uint32_t data);
  void feedback(bool on);
};

extern IRrecv IrReceiver;

const char *getProtocolString(decode_type_t p);
