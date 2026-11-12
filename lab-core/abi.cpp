// Emery Lab mini core (MIT): the small C++ runtime the Uno needs, like the real
// core's new.cpp and abi.cpp: new and delete on the 2 KB heap, and what to do
// if a pure virtual function is ever called (stop there, as the real one does).
#include <stdlib.h>

void *operator new(size_t n) { return malloc(n); }
void *operator new[](size_t n) { return malloc(n); }
void *operator new(size_t, void *where) noexcept { return where; }
void operator delete(void *p) noexcept { free(p); }
void operator delete[](void *p) noexcept { free(p); }
void operator delete(void *p, size_t) noexcept { free(p); }
void operator delete[](void *p, size_t) noexcept { free(p); }

extern "C" void __cxa_pure_virtual() {
  while (1) {}
}
extern "C" void __cxa_deleted_virtual() {
  while (1) {}
}
