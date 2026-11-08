// Blink without delay(): two LEDs blink at their own speed, at the same time.
// delay() stops everything while it waits; millis() only looks at the clock,
// so the loop keeps running and can do many things "at once".
const int RED = 13;
const int GREEN = 12;

unsigned long redLast = 0, greenLast = 0; // when each one last switched
bool redOn = false, greenOn = false;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
}

void loop() {
  unsigned long now = millis(); // milliseconds since the board started

  if (now - redLast >= 1000) {  // every second
    redLast = now;
    redOn = !redOn;
    digitalWrite(RED, redOn ? HIGH : LOW);
  }
  if (now - greenLast >= 300) { // every 0.3 seconds
    greenLast = now;
    greenOn = !greenOn;
    digitalWrite(GREEN, greenOn ? HIGH : LOW);
  }
}
