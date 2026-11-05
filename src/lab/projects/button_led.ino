// Button LED: hold the button and the LED turns on. Let go and it turns off.
const int BUTTON = 2;
const int LED = 13;
bool wasPressed = false;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP); // the button connects pin 2 to GND when pressed
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  bool pressed = digitalRead(BUTTON) == LOW;
  digitalWrite(LED, pressed ? HIGH : LOW);
  if (pressed != wasPressed) {
    Serial.println(pressed ? "Button pressed" : "Button released");
    wasPressed = pressed;
  }
  delay(10);
}
