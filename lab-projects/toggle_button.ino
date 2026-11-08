// Button that toggles: press once, the LED stays on; press again, it goes off.
// A real button "bounces" (it flickers on and off for a few milliseconds),
// so the code only believes a change that lasts more than 30 ms.
const int BUTTON = 2;
const int LED = 13;

bool ledOn = false;
int lastReading = HIGH;     // what the pin said last time
int pressed = HIGH;         // the button's settled state
unsigned long changedAt = 0;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP); // pressed = LOW
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int reading = digitalRead(BUTTON);
  if (reading != lastReading) {  // it changed: start the 30 ms wait again
    changedAt = millis();
    lastReading = reading;
  }
  if (millis() - changedAt > 30 && reading != pressed) {
    pressed = reading;
    if (pressed == LOW) {        // a new press
      ledOn = !ledOn;
      digitalWrite(LED, ledOn ? HIGH : LOW);
      Serial.println(ledOn ? "LED on" : "LED off");
    }
  }
}
