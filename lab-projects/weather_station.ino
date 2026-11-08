// Weather station: temperature and humidity from a DHT22, air pressure from a
// BMP280, shown on a 16x2 screen and printed on the serial monitor.
#include <Wire.h>
#include <DHT.h>
#include <Adafruit_BMP280.h>
#include <LiquidCrystal_I2C.h>

DHT dht(2, DHT22);                  // the DHT22's DATA pin on D2
Adafruit_BMP280 bmp;                // I2C: SDA on A4, SCL on A5
LiquidCrystal_I2C lcd(0x27, 16, 2); // the screen shares the same two wires

bool hasBmp = false;

void setup() {
  Serial.begin(9600);
  dht.begin();
  lcd.init();
  lcd.backlight();
  hasBmp = bmp.begin(0x76);         // most BMP280 boards answer at 0x76
  if (!hasBmp) Serial.println("BMP280 not found: check SDA and SCL");
}

void loop() {
  float temp = dht.readTemperature();
  float humidity = dht.readHumidity();
  float hPa = hasBmp ? bmp.readPressure() / 100 : 0;

  lcd.setCursor(0, 0);
  if (isnan(temp)) {
    lcd.print("DHT22: no answer");
  } else {
    lcd.print(temp, 1);
    lcd.print(" C  ");
    lcd.print(humidity, 0);
    lcd.print(" %    ");
  }
  lcd.setCursor(0, 1);
  lcd.print(hPa, 0);
  lcd.print(" hPa         ");

  Serial.print("temp: ");
  Serial.print(temp, 1);
  Serial.print(" C  humidity: ");
  Serial.print(humidity, 0);
  Serial.print(" %  pressure: ");
  Serial.print(hPa, 1);
  Serial.println(" hPa");
  delay(2000);                      // a DHT22 needs 2 s between readings
}
