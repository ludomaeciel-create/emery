// Clap light: clap once to turn the LED on, clap again to turn it off.
const int SENSOR = 3; // the sound sensor's digital output: HIGH when it is loud
const int LED = 13;
bool on = false;

void setup() {
  pinMode(SENSOR, INPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(SENSOR) == HIGH) {
    on = !on;
    digitalWrite(LED, on ? HIGH : LOW);
    Serial.println(on ? "Clap: light on" : "Clap: light off");
    delay(300); // wait until the clap is over
  }
}
