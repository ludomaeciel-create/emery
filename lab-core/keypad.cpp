// Emery Lab mini core (MIT): Keypad. See Keypad.h.
#include "Keypad.h"

Keypad::Keypad(char *userKeymap, byte *row, byte *col, byte numRows, byte numCols)
    : keymap(userKeymap), rowPins(row), colPins(col), rows(numRows), cols(numCols) {
  for (byte r = 0; r < rows; r++) pinMode(rowPins[r], INPUT_PULLUP);
  // Columns rest as inputs with pull-ups: never two outputs fighting.
  for (byte c = 0; c < cols; c++) pinMode(colPins[c], INPUT_PULLUP);
}

// One pass over the keypad: the first key found down, or NO_KEY.
char Keypad::scan() {
  char found = NO_KEY;
  for (byte c = 0; c < cols && found == NO_KEY; c++) {
    pinMode(colPins[c], OUTPUT);   // still HIGH (the pull-up's level)
    digitalWrite(colPins[c], LOW); // this column active
    for (byte r = 0; r < rows; r++)
      if (digitalRead(rowPins[r]) == LOW) {
        found = keymap[r * cols + c];
        break;
      }
    digitalWrite(colPins[c], HIGH);
    pinMode(colPins[c], INPUT_PULLUP);
  }
  return found;
}

void Keypad::setState(KeyState s) {
  state = s;
  changed = true;
  if (onEvent) onEvent(current);
}

char Keypad::getKey() {
  changed = false;
  unsigned long now = millis();
  if (now - lastScan < debounceMs) return NO_KEY;
  lastScan = now;
  char k = scan();
  if (k != NO_KEY && current == NO_KEY) {
    current = k;
    pressedAt = now;
    setState(PRESSED);
    return k;
  }
  if (k != NO_KEY && k == current) {
    if (state == PRESSED && now - pressedAt >= holdMs) setState(HOLD);
    return NO_KEY;
  }
  if (k == NO_KEY && current != NO_KEY) {
    setState(RELEASED);
    current = NO_KEY;
    state = IDLE;
    return NO_KEY;
  }
  if (k != NO_KEY && k != current) {
    // Slid to another key: the old one is released, the new one pressed.
    setState(RELEASED);
    current = k;
    pressedAt = now;
    setState(PRESSED);
    return k;
  }
  return NO_KEY;
}

char Keypad::waitForKey() {
  char k;
  while ((k = getKey()) == NO_KEY) {}
  return k;
}

// From the last scan (call getKey() in loop() to keep it fresh).
bool Keypad::isPressed(char keyChar) {
  return current == keyChar && (state == PRESSED || state == HOLD);
}
