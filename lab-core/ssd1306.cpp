// Emery Lab mini core (MIT): Adafruit_SSD1306. See Adafruit_SSD1306.h.
//
// The SSD1306 keeps the 128×64 picture as 8 "pages" of 128 bytes: each byte is
// a column of 8 pixels, the lowest bit at the top. Over I2C, each message
// starts with a control byte: 0x00 for commands, 0x40 for picture bytes.
#include "Adafruit_SSD1306.h"
#include <stdlib.h>
#include <string.h>

Adafruit_SSD1306::Adafruit_SSD1306(uint8_t w, uint8_t h, TwoWire *twi, int8_t rstPin, uint32_t, uint32_t)
    : Adafruit_GFX(w, h), wire(twi ? twi : &Wire), rst(rstPin) {}
Adafruit_SSD1306::Adafruit_SSD1306(int8_t rstPin) : Adafruit_GFX(128, 64), wire(&Wire), rst(rstPin) {}
Adafruit_SSD1306::~Adafruit_SSD1306() { free(buffer); }

void Adafruit_SSD1306::ssd1306_command(uint8_t c) {
  wire->beginTransmission(addr);
  wire->write((uint8_t)0x00);
  wire->write(c);
  wire->endTransmission();
}

// Several commands in one message (as many as the 32-byte Wire buffer holds).
void Adafruit_SSD1306::commands(const uint8_t *list, uint8_t n) {
  wire->beginTransmission(addr);
  wire->write((uint8_t)0x00);
  uint8_t sent = 1;
  while (n--) {
    if (sent >= 32) {
      wire->endTransmission();
      wire->beginTransmission(addr);
      wire->write((uint8_t)0x00);
      sent = 1;
    }
    wire->write(*list++);
    sent++;
  }
  wire->endTransmission();
}

bool Adafruit_SSD1306::begin(uint8_t vcs, uint8_t a, bool reset, bool periphBegin) {
  if (!buffer && !(buffer = (uint8_t *)malloc(WIDTH * ((HEIGHT + 7) / 8)))) return false;
  clearDisplay();
  vccstate = vcs;
  addr = a ? a : (HEIGHT == 32 ? 0x3C : 0x3D);
  if (periphBegin) wire->begin();
  if (reset && rst >= 0) {
    pinMode(rst, OUTPUT);
    digitalWrite(rst, HIGH); delay(1);
    digitalWrite(rst, LOW); delay(10);
    digitalWrite(rst, HIGH);
  }
  contrast = HEIGHT == 32 ? 0x8F : (vcs == SSD1306_EXTERNALVCC ? 0x9F : 0xCF);
  const uint8_t init[] = {
    SSD1306_DISPLAYOFF, SSD1306_SETDISPLAYCLOCKDIV, 0x80, SSD1306_SETMULTIPLEX, (uint8_t)(HEIGHT - 1),
    SSD1306_SETDISPLAYOFFSET, 0x00, SSD1306_SETSTARTLINE | 0x0,
    // The charge pump makes the screen's high voltage from 3.3–5 V: off with SSD1306_EXTERNALVCC (the screen stays dark).
    SSD1306_CHARGEPUMP, (uint8_t)(vcs == SSD1306_EXTERNALVCC ? 0x10 : 0x14),
    SSD1306_MEMORYMODE, 0x00, SSD1306_SEGREMAP | 0x1, SSD1306_COMSCANDEC,
    SSD1306_SETCOMPINS, (uint8_t)(HEIGHT == 32 ? 0x02 : 0x12), SSD1306_SETCONTRAST, contrast,
    SSD1306_SETPRECHARGE, (uint8_t)(vcs == SSD1306_EXTERNALVCC ? 0x22 : 0xF1), SSD1306_SETVCOMDETECT, 0x40,
    SSD1306_DISPLAYALLON_RESUME, SSD1306_NORMALDISPLAY, SSD1306_DEACTIVATE_SCROLL, SSD1306_DISPLAYON,
  };
  commands(init, sizeof init);
  // A little splash, like the real library's logo, until the sketch draws: "Emery Lab".
  setTextSize(1);
  setTextColor(SSD1306_WHITE);
  setCursor((WIDTH - 9 * 6) / 2, (HEIGHT - 8) / 2);
  print("Emery Lab");
  setCursor(0, 0);
  return true;
}

void Adafruit_SSD1306::clearDisplay() {
  if (buffer) memset(buffer, 0, WIDTH * ((HEIGHT + 7) / 8));
}

void Adafruit_SSD1306::display() {
  if (!buffer) return;
  const uint8_t where[] = {SSD1306_PAGEADDR, 0, 0xFF, SSD1306_COLUMNADDR, 0, (uint8_t)(WIDTH - 1)};
  commands(where, sizeof where);
  uint16_t n = WIDTH * ((HEIGHT + 7) / 8);
  uint8_t *p = buffer;
  while (n) {
    wire->beginTransmission(addr);
    wire->write((uint8_t)0x40);
    for (uint8_t i = 1; i < 32 && n; i++, n--) wire->write(*p++);
    wire->endTransmission();
  }
}

void Adafruit_SSD1306::drawPixel(int16_t x, int16_t y, uint16_t color) {
  if (!buffer || x < 0 || y < 0 || x >= width() || y >= height()) return;
  switch (getRotation()) {
    case 1: { int16_t t = x; x = WIDTH - 1 - y; y = t; break; }
    case 2: x = WIDTH - 1 - x; y = HEIGHT - 1 - y; break;
    case 3: { int16_t t = x; x = y; y = HEIGHT - 1 - t; break; }
  }
  uint8_t &b = buffer[x + (y / 8) * WIDTH], bit = 1 << (y & 7);
  if (color == SSD1306_WHITE) b |= bit;
  else if (color == SSD1306_BLACK) b &= ~bit;
  else if (color == SSD1306_INVERSE) b ^= bit;
}

void Adafruit_SSD1306::drawFastHLine(int16_t x, int16_t y, int16_t w, uint16_t color) { for (int16_t i = 0; i < w; i++) drawPixel(x + i, y, color); }
void Adafruit_SSD1306::drawFastVLine(int16_t x, int16_t y, int16_t h, uint16_t color) { for (int16_t i = 0; i < h; i++) drawPixel(x, y + i, color); }

bool Adafruit_SSD1306::getPixel(int16_t x, int16_t y) {
  if (!buffer || x < 0 || y < 0 || x >= width() || y >= height()) return false;
  switch (getRotation()) {
    case 1: { int16_t t = x; x = WIDTH - 1 - y; y = t; break; }
    case 2: x = WIDTH - 1 - x; y = HEIGHT - 1 - y; break;
    case 3: { int16_t t = x; x = y; y = HEIGHT - 1 - t; break; }
  }
  return buffer[x + (y / 8) * WIDTH] & (1 << (y & 7));
}

void Adafruit_SSD1306::invertDisplay(bool on) { ssd1306_command(on ? SSD1306_INVERTDISPLAY : SSD1306_NORMALDISPLAY); }

void Adafruit_SSD1306::dim(bool d) {
  const uint8_t c[] = {SSD1306_SETCONTRAST, (uint8_t)(d ? 0 : contrast)};
  commands(c, 2);
}

void Adafruit_SSD1306::startscrollright(uint8_t start, uint8_t stop) {
  const uint8_t c[] = {SSD1306_RIGHT_HORIZONTAL_SCROLL, 0x00, start, 0x00, stop, 0x00, 0xFF, SSD1306_ACTIVATE_SCROLL};
  commands(c, sizeof c);
}
void Adafruit_SSD1306::startscrollleft(uint8_t start, uint8_t stop) {
  const uint8_t c[] = {SSD1306_LEFT_HORIZONTAL_SCROLL, 0x00, start, 0x00, stop, 0x00, 0xFF, SSD1306_ACTIVATE_SCROLL};
  commands(c, sizeof c);
}
void Adafruit_SSD1306::startscrolldiagright(uint8_t start, uint8_t stop) {
  const uint8_t c[] = {SSD1306_SET_VERTICAL_SCROLL_AREA, 0x00, (uint8_t)HEIGHT, SSD1306_VERTICAL_AND_RIGHT_HORIZONTAL_SCROLL, 0x00, start, 0x00, stop, 0x01, SSD1306_ACTIVATE_SCROLL};
  commands(c, sizeof c);
}
void Adafruit_SSD1306::startscrolldiagleft(uint8_t start, uint8_t stop) {
  const uint8_t c[] = {SSD1306_SET_VERTICAL_SCROLL_AREA, 0x00, (uint8_t)HEIGHT, SSD1306_VERTICAL_AND_LEFT_HORIZONTAL_SCROLL, 0x00, start, 0x00, stop, 0x01, SSD1306_ACTIVATE_SCROLL};
  commands(c, sizeof c);
}
void Adafruit_SSD1306::stopscroll() { ssd1306_command(SSD1306_DEACTIVATE_SCROLL); }
