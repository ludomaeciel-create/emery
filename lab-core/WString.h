// Emery Lab mini core: String, the text type of the Arduino language.
// Same use as the real one (+, +=, ==, length, indexOf, substring, toInt…),
// with the text kept on the heap like on a real Uno, so memory runs out at the
// same moment it would there. Written for Emery (MIT); not the Arduino code.
#pragma once
#include <stdint.h>
#include <stddef.h>

class String {
public:
  String(const char *s = "");
  String(const String &s);
  explicit String(char c);
  explicit String(unsigned char n, unsigned char base = 10);
  explicit String(int n, unsigned char base = 10);
  explicit String(unsigned int n, unsigned char base = 10);
  explicit String(long n, unsigned char base = 10);
  explicit String(unsigned long n, unsigned char base = 10);
  explicit String(float x, unsigned char decimals = 2);
  explicit String(double x, unsigned char decimals = 2);
  ~String();

  String &operator=(const String &s);
  String &operator=(const char *s);

  /** Adds to the end. Returns false if there was no memory. */
  bool concat(const String &s);
  bool concat(const char *s);
  bool concat(char c);
  bool concat(unsigned char n);
  bool concat(int n);
  bool concat(unsigned int n);
  bool concat(long n);
  bool concat(unsigned long n);
  bool concat(float x);
  bool concat(double x);
  template <typename T> String &operator+=(T x) { concat(x); return *this; }

  unsigned int length() const { return len; }
  bool isEmpty() const { return len == 0; }
  const char *c_str() const { return buf ? buf : ""; }
  bool reserve(unsigned int size);

  char charAt(unsigned int i) const { return i < len ? buf[i] : 0; }
  void setCharAt(unsigned int i, char c) { if (i < len) buf[i] = c; }
  char operator[](unsigned int i) const { return charAt(i); }
  char &operator[](unsigned int i);

  int compareTo(const String &s) const;
  bool equals(const String &s) const { return compareTo(s) == 0; }
  bool equals(const char *s) const;
  bool equalsIgnoreCase(const String &s) const;
  bool startsWith(const String &s) const { return startsWith(s, 0); }
  bool startsWith(const String &s, unsigned int offset) const;
  bool endsWith(const String &s) const;
  bool operator==(const String &s) const { return equals(s); }
  bool operator==(const char *s) const { return equals(s); }
  bool operator!=(const String &s) const { return !equals(s); }
  bool operator!=(const char *s) const { return !equals(s); }
  bool operator<(const String &s) const { return compareTo(s) < 0; }
  bool operator>(const String &s) const { return compareTo(s) > 0; }
  bool operator<=(const String &s) const { return compareTo(s) <= 0; }
  bool operator>=(const String &s) const { return compareTo(s) >= 0; }

  /** Where it is found (from `from`), or -1. */
  int indexOf(char c, unsigned int from = 0) const;
  int indexOf(const String &s, unsigned int from = 0) const;
  int lastIndexOf(char c) const;
  int lastIndexOf(const String &s) const;
  String substring(unsigned int from) const { return substring(from, len); }
  String substring(unsigned int from, unsigned int to) const;

  void replace(char find, char with);
  void replace(const String &find, const String &with);
  void remove(unsigned int index);
  void remove(unsigned int index, unsigned int count);
  void toLowerCase();
  void toUpperCase();
  void trim();

  long toInt() const;
  float toFloat() const;
  double toDouble() const { return toFloat(); }
  void toCharArray(char *out, unsigned int size, unsigned int from = 0) const;
  void getBytes(unsigned char *out, unsigned int size, unsigned int from = 0) const { toCharArray((char *)out, size, from); }

private:
  char *buf = 0;
  unsigned int cap = 0, len = 0;
  bool copy(const char *s, unsigned int n);
  bool append(const char *s, unsigned int n);
};

String operator+(const String &a, const String &b);
String operator+(const String &a, const char *b);
String operator+(const char *a, const String &b);
String operator+(const String &a, char b);
String operator+(const String &a, int b);
String operator+(const String &a, unsigned int b);
String operator+(const String &a, long b);
String operator+(const String &a, unsigned long b);
String operator+(const String &a, float b);
String operator+(const String &a, double b);
