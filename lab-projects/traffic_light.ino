// Traffic light: red, then yellow, then green, again and again.
const int RED = 13;
const int YELLOW = 12;
const int GREEN = 11;

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  pinMode(GREEN, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(RED, HIGH);
  Serial.println("RED: stop");
  delay(3000);
  digitalWrite(RED, LOW);

  digitalWrite(YELLOW, HIGH);
  Serial.println("YELLOW: get ready");
  delay(1000);
  digitalWrite(YELLOW, LOW);

  digitalWrite(GREEN, HIGH);
  Serial.println("GREEN: go");
  delay(3000);
  digitalWrite(GREEN, LOW);
}
