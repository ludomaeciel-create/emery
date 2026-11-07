// Thermometer: the TMP36 gives 0.5 V at 0 °C and 10 mV more for every degree.
// Above 30 °C the red LED warns that it is hot.
const int SENSOR = A0;
const int LED = 13;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(SENSOR);          // 0 … 1023
  double volts = raw * 5.0 / 1023.0;     // 0 … 5 V
  double celsius = (volts - 0.5) * 100;  // the TMP36 rule
  Serial.print("Temperature: ");
  Serial.print(celsius, 1);
  Serial.println(" C");
  digitalWrite(LED, celsius > 30 ? HIGH : LOW);
  delay(500);
}
