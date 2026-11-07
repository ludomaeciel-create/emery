// RGB colours: one LED with three tiny lights inside (red, green, blue).
// Turning them on together mixes new colours, like paint, but with light.
const int RED = 9;
const int GREEN = 10;
const int BLUE = 11;

void show(int r, int g, int b, const char* name) {
  digitalWrite(RED, r);
  digitalWrite(GREEN, g);
  digitalWrite(BLUE, b);
  Serial.println(name);
  delay(800);
}

void setup() {
  pinMode(RED, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(BLUE, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  show(HIGH, LOW, LOW, "red");
  show(LOW, HIGH, LOW, "green");
  show(LOW, LOW, HIGH, "blue");
  show(HIGH, HIGH, LOW, "yellow = red + green");
  show(LOW, HIGH, HIGH, "cyan = green + blue");
  show(HIGH, LOW, HIGH, "magenta = red + blue");
  show(HIGH, HIGH, HIGH, "white = all three");
}
