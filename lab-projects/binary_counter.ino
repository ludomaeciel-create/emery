// Count the presses in binary: three LEDs show the count from 0 to 7.
// Each LED is one "bit": 1, 2 and 4. Add the lit ones to read the number.
const int BUTTON = 2;
const int LEDS[3] = {11, 12, 13}; // the 1, 2 and 4 LEDs

int count = 0;
int lastState = HIGH;

void show(int n) {
  for (int bit = 0; bit < 3; bit++) {
    digitalWrite(LEDS[bit], (n >> bit) & 1 ? HIGH : LOW); // is this bit set?
  }
}

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  for (int i = 0; i < 3; i++) pinMode(LEDS[i], OUTPUT);
  Serial.begin(9600);
  show(0);
}

void loop() {
  int state = digitalRead(BUTTON);
  if (state == LOW && lastState == HIGH) { // just pressed
    count = (count + 1) % 8;               // after 7 comes 0 again
    show(count);
    Serial.print("presses: ");
    Serial.println(count);
    delay(30);                             // let the button settle
  }
  lastState = state;
}
