// Smooth a jumpy reading: the light sensor's value jumps when a shadow passes.
// Averaging the last 10 readings gives a calm value; the LED follows it gently.
// Open the serial monitor to see both numbers side by side.
const int SENSOR = A0;
const int LED = 9;        // a ~ pin, so it can dim
const int N = 10;         // how many readings to average

int readings[N];          // the last N readings
int next = 0;             // where the next one goes
long total = 0;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  for (int i = 0; i < N; i++) {
    readings[i] = analogRead(SENSOR);
    total += readings[i];
  }
}

void loop() {
  total -= readings[next];            // forget the oldest
  readings[next] = analogRead(SENSOR);
  total += readings[next];            // add the newest
  next = (next + 1) % N;

  int smooth = total / N;
  analogWrite(LED, constrain(map(smooth, 550, 950, 0, 255), 0, 255));

  Serial.print("raw: ");
  Serial.print(readings[(next + N - 1) % N]);
  Serial.print("  smooth: ");
  Serial.println(smooth);
  delay(50);
}
