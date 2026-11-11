// Emery Lab mini core (MIT): String. See WString.h.
#include "WString.h"
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

// Numbers to text, in any base from 2 to 36 (like the real core's itoa).
static void ultoa_base(unsigned long n, char *out, unsigned char base) {
  if (base < 2 || base > 36) base = 10;
  char tmp[33];
  int i = 0;
  do {
    unsigned char d = n % base;
    tmp[i++] = d < 10 ? '0' + d : 'a' + d - 10;
    n /= base;
  } while (n);
  while (i) *out++ = tmp[--i];
  *out = 0;
}
static void ltoa_base(long n, char *out, unsigned char base) {
  // A minus sign only in base 10, like the Arduino core (in hex, -1 is ffffffff).
  if (n < 0 && base == 10) {
    *out++ = '-';
    ultoa_base((unsigned long)(-n), out, base);
  } else ultoa_base((unsigned long)n, out, base);
}
static void dtoa_fixed(double x, char *out, unsigned char decimals) {
  if (decimals > 7) decimals = 7;
  if (x != x) { strcpy(out, "nan"); return; }
  if (x > 4294967040.0 || x < -4294967040.0) { strcpy(out, "ovf"); return; }
  if (x < 0) { *out++ = '-'; x = -x; }
  double r = 0.5;
  for (unsigned char i = 0; i < decimals; i++) r /= 10;
  x += r;
  unsigned long whole = (unsigned long)x;
  ultoa_base(whole, out, 10);
  if (!decimals) return;
  out += strlen(out);
  *out++ = '.';
  double frac = x - whole;
  for (unsigned char i = 0; i < decimals; i++) {
    frac *= 10;
    int d = (int)frac;
    *out++ = '0' + d;
    frac -= d;
  }
  *out = 0;
}

bool String::reserve(unsigned int size) {
  if (buf && cap >= size) return true;
  char *b = (char *)realloc(buf, size + 1);
  if (!b) return false;
  if (!buf) b[0] = 0;
  buf = b;
  cap = size;
  return true;
}

bool String::copy(const char *s, unsigned int n) {
  if (!reserve(n)) {
    // No memory: the string becomes empty (the real core does the same).
    free(buf);
    buf = 0;
    cap = len = 0;
    return false;
  }
  memmove(buf, s, n);
  buf[n] = 0;
  len = n;
  return true;
}

bool String::append(const char *s, unsigned int n) {
  if (!n) return true;
  unsigned int total = len + n;
  // Appending part of itself: keep where the text was.
  bool self = buf && s >= buf && s < buf + len;
  unsigned int at = self ? s - buf : 0;
  if (!reserve(total)) return false;
  if (self) s = buf + at;
  memmove(buf + len, s, n);
  len = total;
  buf[len] = 0;
  return true;
}

String::String(const char *s) { copy(s ? s : "", s ? strlen(s) : 0); }
String::String(const String &s) { copy(s.c_str(), s.len); }
String::String(char c) { char t[2] = {c, 0}; copy(t, 1); }
String::String(unsigned char n, unsigned char base) { char t[9]; ultoa_base(n, t, base); copy(t, strlen(t)); }
String::String(int n, unsigned char base) { char t[34]; ltoa_base(base == 10 ? (long)n : (long)(unsigned int)n, t, base); copy(t, strlen(t)); }
String::String(unsigned int n, unsigned char base) { char t[33]; ultoa_base(n, t, base); copy(t, strlen(t)); }
String::String(long n, unsigned char base) { char t[34]; ltoa_base(n, t, base); copy(t, strlen(t)); }
String::String(unsigned long n, unsigned char base) { char t[33]; ultoa_base(n, t, base); copy(t, strlen(t)); }
String::String(float x, unsigned char decimals) { char t[24]; dtoa_fixed(x, t, decimals); copy(t, strlen(t)); }
String::String(double x, unsigned char decimals) { char t[24]; dtoa_fixed(x, t, decimals); copy(t, strlen(t)); }
String::~String() { free(buf); }

String &String::operator=(const String &s) {
  if (this != &s) copy(s.c_str(), s.len);
  return *this;
}
String &String::operator=(const char *s) {
  copy(s ? s : "", s ? strlen(s) : 0);
  return *this;
}

bool String::concat(const String &s) { return append(s.c_str(), s.len); }
bool String::concat(const char *s) { return s ? append(s, strlen(s)) : false; }
bool String::concat(char c) { return append(&c, 1); }
bool String::concat(unsigned char n) { char t[4]; ultoa_base(n, t, 10); return concat(t); }
bool String::concat(int n) { char t[8]; ltoa_base(n, t, 10); return concat(t); }
bool String::concat(unsigned int n) { char t[7]; ultoa_base(n, t, 10); return concat(t); }
bool String::concat(long n) { char t[12]; ltoa_base(n, t, 10); return concat(t); }
bool String::concat(unsigned long n) { char t[11]; ultoa_base(n, t, 10); return concat(t); }
bool String::concat(float x) { char t[24]; dtoa_fixed(x, t, 2); return concat(t); }
bool String::concat(double x) { char t[24]; dtoa_fixed(x, t, 2); return concat(t); }

char &String::operator[](unsigned int i) {
  static char dummy;
  if (i >= len) { dummy = 0; return dummy; }
  return buf[i];
}

int String::compareTo(const String &s) const { return strcmp(c_str(), s.c_str()); }
bool String::equals(const char *s) const { return strcmp(c_str(), s ? s : "") == 0; }
bool String::equalsIgnoreCase(const String &s) const {
  if (len != s.len) return false;
  for (unsigned int i = 0; i < len; i++)
    if (tolower((unsigned char)buf[i]) != tolower((unsigned char)s.buf[i])) return false;
  return true;
}
bool String::startsWith(const String &s, unsigned int offset) const {
  return offset + s.len <= len && strncmp(c_str() + offset, s.c_str(), s.len) == 0;
}
bool String::endsWith(const String &s) const {
  return s.len <= len && strcmp(c_str() + len - s.len, s.c_str()) == 0;
}

int String::indexOf(char c, unsigned int from) const {
  if (from >= len) return -1;
  const char *p = strchr(buf + from, c);
  return p ? p - buf : -1;
}
int String::indexOf(const String &s, unsigned int from) const {
  if (from > len) return -1;
  const char *p = strstr(c_str() + from, s.c_str());
  return p ? p - c_str() : -1;
}
int String::lastIndexOf(char c) const {
  for (int i = (int)len - 1; i >= 0; i--)
    if (buf[i] == c) return i;
  return -1;
}
int String::lastIndexOf(const String &s) const {
  if (s.len > len) return -1;
  for (int i = (int)(len - s.len); i >= 0; i--)
    if (strncmp(buf + i, s.c_str(), s.len) == 0) return i;
  return -1;
}
String String::substring(unsigned int from, unsigned int to) const {
  // Like the real one: the two ends may be given in either order.
  if (from > to) { unsigned int t = from; from = to; to = t; }
  if (from >= len) return String("");
  if (to > len) to = len;
  String out;
  out.copy(buf + from, to - from);
  return out;
}

void String::replace(char find, char with) {
  for (unsigned int i = 0; i < len; i++)
    if (buf[i] == find) buf[i] = with;
}
void String::replace(const String &find, const String &with) {
  if (!find.len || !len) return;
  String out;
  unsigned int i = 0;
  while (i < len) {
    if (strncmp(buf + i, find.c_str(), find.len) == 0) {
      out.concat(with);
      i += find.len;
    } else out.append(buf + i++, 1);
  }
  *this = out;
}
void String::remove(unsigned int index) { remove(index, (unsigned int)-1); }
void String::remove(unsigned int index, unsigned int count) {
  if (index >= len) return;
  if (count > len - index) count = len - index;
  memmove(buf + index, buf + index + count, len - index - count + 1);
  len -= count;
}
void String::toLowerCase() { for (unsigned int i = 0; i < len; i++) buf[i] = tolower((unsigned char)buf[i]); }
void String::toUpperCase() { for (unsigned int i = 0; i < len; i++) buf[i] = toupper((unsigned char)buf[i]); }
void String::trim() {
  if (!len) return;
  unsigned int a = 0, b = len;
  while (a < b && isspace((unsigned char)buf[a])) a++;
  while (b > a && isspace((unsigned char)buf[b - 1])) b--;
  memmove(buf, buf + a, b - a);
  len = b - a;
  buf[len] = 0;
}

long String::toInt() const { return atol(c_str()); }
float String::toFloat() const { return (float)atof(c_str()); }
void String::toCharArray(char *out, unsigned int size, unsigned int from) const {
  if (!size || !out) return;
  unsigned int n = from < len ? len - from : 0;
  if (n > size - 1) n = size - 1;
  if (n) memcpy(out, buf + from, n);
  out[n] = 0;
}

String operator+(const String &a, const String &b) { String s(a); s.concat(b); return s; }
String operator+(const String &a, const char *b) { String s(a); s.concat(b); return s; }
String operator+(const char *a, const String &b) { String s(a); s.concat(b); return s; }
String operator+(const String &a, char b) { String s(a); s.concat(b); return s; }
String operator+(const String &a, int b) { String s(a); s.concat(b); return s; }
String operator+(const String &a, unsigned int b) { String s(a); s.concat(b); return s; }
String operator+(const String &a, long b) { String s(a); s.concat(b); return s; }
String operator+(const String &a, unsigned long b) { String s(a); s.concat(b); return s; }
String operator+(const String &a, float b) { String s(a); s.concat(b); return s; }
String operator+(const String &a, double b) { String s(a); s.concat(b); return s; }
