// Pedestrian crossing, written as a "state machine": the light is always in
// one state (GREEN, YELLOW, RED), and each state knows what moves it on.
// Cars have green until someone presses the button; then yellow, then red so
// people can cross, then green again. millis() keeps time, so the button is
// heard at any moment.
const int RED = 13, YELLOW = 12, GREEN = 11;
const int BUTTON = 2;

enum State { CARS_GO, SLOW_DOWN, PEOPLE_CROSS };
State state = CARS_GO;
unsigned long since = 0;   // when we entered this state
bool asked = false;        // someone pressed the button

void lights(int r, int y, int g) {
  digitalWrite(RED, r);
  digitalWrite(YELLOW, y);
  digitalWrite(GREEN, g);
}

void enter(State s) {
  state = s;
  since = millis();
}

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  Serial.begin(9600);
  enter(CARS_GO);
}

void loop() {
  if (digitalRead(BUTTON) == LOW && !asked) {
    asked = true;
    Serial.println("Button: wait for red...");
  }
  unsigned long t = millis() - since;

  switch (state) {
    case CARS_GO:
      lights(LOW, LOW, HIGH);
      if (asked && t > 2000) enter(SLOW_DOWN);  // at least 2 s of green first
      break;
    case SLOW_DOWN:
      lights(LOW, HIGH, LOW);
      if (t > 2000) {
        enter(PEOPLE_CROSS);
        Serial.println("Red: you can cross.");
      }
      break;
    case PEOPLE_CROSS:
      lights(HIGH, LOW, LOW);
      if (t > 5000) {
        asked = false;
        enter(CARS_GO);
      }
      break;
  }
}
