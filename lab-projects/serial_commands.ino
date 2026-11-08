// Serial commands: type in the serial monitor's box and press Enter.
//   1 = LED on   0 = LED off   + = brighter   - = dimmer   b = blink 3 times
// Serial.read() takes what you typed one character at a time.
const int LED = 9;
int level = 0;

void show() {
  analogWrite(LED, level);
  Serial.print("LED level: ");
  Serial.println(level);
}

void setup() {
  Serial.begin(9600);
  Serial.println("Type 1, 0, +, - or b and press Enter.");
}

void loop() {
  if (Serial.available() > 0) {
    char c = Serial.read();
    if (c == '1') { level = 255; show(); }
    else if (c == '0') { level = 0; show(); }
    else if (c == '+') { level = min(level + 50, 255); show(); }
    else if (c == '-') { level = max(level - 50, 0); show(); }
    else if (c == 'b') {
      Serial.println("Blink!");
      for (int i = 0; i < 3; i++) {
        analogWrite(LED, 255);
        delay(200);
        analogWrite(LED, 0);
        delay(200);
      }
      show();
    }
    else if (c != '\n' && c != '\r') {
      Serial.print("Unknown command: ");
      Serial.print(c);
      Serial.println();
    }
  }
}
