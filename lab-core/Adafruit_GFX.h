// Emery Lab mini core: Adafruit_GFX, the drawing every Adafruit screen shares:
// pixels, lines, rectangles, circles, triangles, rounded boxes, bitmaps and
// text (the 5×7 font, sizes, colours, wrapping, rotation). Same names and
// behaviour as Adafruit's library, so tutorial code works unchanged.
// Written for Emery (MIT); not Adafruit's code. Custom fonts (setFont) are not
// included: text uses the built-in font.
#pragma once
#include "Arduino.h"

class Adafruit_GFX : public Print {
public:
  Adafruit_GFX(int16_t w, int16_t h);
  virtual ~Adafruit_GFX() {}

  // The one thing a screen must do.
  virtual void drawPixel(int16_t x, int16_t y, uint16_t color) = 0;

  // Shapes.
  virtual void drawFastVLine(int16_t x, int16_t y, int16_t h, uint16_t color);
  virtual void drawFastHLine(int16_t x, int16_t y, int16_t w, uint16_t color);
  virtual void fillRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t color);
  virtual void fillScreen(uint16_t color);
  void drawLine(int16_t x0, int16_t y0, int16_t x1, int16_t y1, uint16_t color);
  void drawRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t color);
  void drawCircle(int16_t x0, int16_t y0, int16_t r, uint16_t color);
  void fillCircle(int16_t x0, int16_t y0, int16_t r, uint16_t color);
  void drawCircleHelper(int16_t x0, int16_t y0, int16_t r, uint8_t corners, uint16_t color);
  void fillCircleHelper(int16_t x0, int16_t y0, int16_t r, uint8_t sides, int16_t delta, uint16_t color);
  void drawTriangle(int16_t x0, int16_t y0, int16_t x1, int16_t y1, int16_t x2, int16_t y2, uint16_t color);
  void fillTriangle(int16_t x0, int16_t y0, int16_t x1, int16_t y1, int16_t x2, int16_t y2, uint16_t color);
  void drawRoundRect(int16_t x, int16_t y, int16_t w, int16_t h, int16_t r, uint16_t color);
  void fillRoundRect(int16_t x, int16_t y, int16_t w, int16_t h, int16_t r, uint16_t color);
  // A picture in flash (PROGMEM) or RAM: rows of bits, highest bit first, each row whole bytes.
  void drawBitmap(int16_t x, int16_t y, const uint8_t bitmap[], int16_t w, int16_t h, uint16_t color);
  void drawBitmap(int16_t x, int16_t y, const uint8_t bitmap[], int16_t w, int16_t h, uint16_t color, uint16_t bg);
  void drawBitmap(int16_t x, int16_t y, uint8_t *bitmap, int16_t w, int16_t h, uint16_t color);
  void drawBitmap(int16_t x, int16_t y, uint8_t *bitmap, int16_t w, int16_t h, uint16_t color, uint16_t bg);
  // Same, but in the XBM order (lowest bit first), as GIMP exports.
  void drawXBitmap(int16_t x, int16_t y, const uint8_t bitmap[], int16_t w, int16_t h, uint16_t color);

  // Drawing in batches (no difference on these screens; here so code using them works).
  virtual void startWrite() {}
  virtual void endWrite() {}
  virtual void writePixel(int16_t x, int16_t y, uint16_t color) { drawPixel(x, y, color); }
  virtual void writeFillRect(int16_t x, int16_t y, int16_t w, int16_t h, uint16_t color) { fillRect(x, y, w, h, color); }
  virtual void writeFastVLine(int16_t x, int16_t y, int16_t h, uint16_t color) { drawFastVLine(x, y, h, color); }
  virtual void writeFastHLine(int16_t x, int16_t y, int16_t w, uint16_t color) { drawFastHLine(x, y, w, color); }
  void writeLine(int16_t x0, int16_t y0, int16_t x1, int16_t y1, uint16_t color) { drawLine(x0, y0, x1, y1, color); }

  // Text.
  void drawChar(int16_t x, int16_t y, unsigned char c, uint16_t color, uint16_t bg, uint8_t size);
  void drawChar(int16_t x, int16_t y, unsigned char c, uint16_t color, uint16_t bg, uint8_t sizeX, uint8_t sizeY);
  size_t write(uint8_t c) override;
  using Print::write;
  void setCursor(int16_t x, int16_t y) { cursorX = x; cursorY = y; }
  int16_t getCursorX() const { return cursorX; }
  int16_t getCursorY() const { return cursorY; }
  /** Size 1: 6×8 pixels a character; 2: 12×16… */
  void setTextSize(uint8_t s) { setTextSize(s, s); }
  void setTextSize(uint8_t sx, uint8_t sy) { textSizeX = sx ? sx : 1; textSizeY = sy ? sy : 1; }
  /** One colour: the background shows through. Two: the letters are drawn on `bg`. */
  void setTextColor(uint16_t c) { textColor = textBg = c; }
  void setTextColor(uint16_t c, uint16_t bg) { textColor = c; textBg = bg; }
  void setTextWrap(bool w) { wrap = w; }
  /** Use the true PC (code page 437) numbers for symbols: then the degree sign is 248, not 247. */
  void cp437(bool x = true) { cp437on = x; }
  void setFont(const void *) {}
  /** Where text would go: its top-left corner and size, without drawing it. */
  void getTextBounds(const char *s, int16_t x, int16_t y, int16_t *x1, int16_t *y1, uint16_t *w, uint16_t *h);
  void getTextBounds(const String &s, int16_t x, int16_t y, int16_t *x1, int16_t *y1, uint16_t *w, uint16_t *h) { getTextBounds(s.c_str(), x, y, x1, y1, w, h); }

  /** 0: normal, 1: a quarter turn, 2: upside down, 3: three quarters. */
  void setRotation(uint8_t r);
  uint8_t getRotation() const { return rotation; }
  int16_t width() const { return _width; }
  int16_t height() const { return _height; }
  virtual void invertDisplay(bool) {}

protected:
  const int16_t WIDTH, HEIGHT; // the screen as built
  int16_t _width, _height;     // as turned by setRotation
  int16_t cursorX = 0, cursorY = 0;
  uint16_t textColor = 0xFFFF, textBg = 0xFFFF;
  uint8_t textSizeX = 1, textSizeY = 1;
  uint8_t rotation = 0;
  bool wrap = true;
  bool cp437on = false;
};
