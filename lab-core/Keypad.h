// Emery Lab mini core: Keypad, for matrix keypads (the 4×4 membrane keypad in
// most kits). Same use as the popular Arduino library: makeKeymap, getKey,
// waitForKey, getState, isPressed, hold and debounce times, an event
// listener. Written for Emery (MIT); not the original library's code.
//
// How it reads the keys: the rows are inputs with pull-ups; one column at a
// time goes LOW, and a pressed key on that column pulls its row LOW.
#pragma once
#include "Arduino.h"

#define makeKeymap(x) ((char *)x)
#define NO_KEY '\0'
typedef char KeypadEvent;
enum KeyState { IDLE, PRESSED, HOLD, RELEASED };

class Keypad {
public:
  Keypad(char *userKeymap, byte *row, byte *col, byte numRows, byte numCols);
  /** The key just pressed, once per press; NO_KEY ('\0') if none. */
  char getKey();
  /** Waits until a key is pressed and returns it. */
  char waitForKey();
  /** What the last key is doing: IDLE, PRESSED, HOLD or RELEASED. */
  KeyState getState() { return state; }
  /** Is this key held down right now? */
  bool isPressed(char keyChar);
  void setDebounceTime(unsigned int ms) { debounceMs = ms < 1 ? 1 : ms; }
  void setHoldTime(unsigned int ms) { holdMs = ms; }
  /** Called with the key each time its state changes (PRESSED, HOLD, RELEASED). */
  void addEventListener(void (*listener)(char)) { onEvent = listener; }
  /** True when the state changed at the last scan. */
  bool keyStateChanged() { return changed; }

private:
  char *keymap;
  byte *rowPins, *colPins;
  byte rows, cols;
  unsigned int debounceMs = 10, holdMs = 500;
  unsigned long lastScan = 0, pressedAt = 0;
  char current = NO_KEY;
  KeyState state = IDLE;
  bool changed = false;
  void (*onEvent)(char) = 0;
  char scan();
  void setState(KeyState s);
};
