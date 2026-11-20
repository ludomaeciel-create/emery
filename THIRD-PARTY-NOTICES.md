# Third-party notices

Parts of Emery's source code are derived from other open-source software.
Their licences require these notices to be kept with the code.

## Island and animation code

MIT License

Copyright (c) 2026 Louis Raillé

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Dependencies

Emery is built with Tauri, Rust crates and npm packages, each under its own
licence (MIT, Apache-2.0 or similar). Their notices ship with each package and
are listed in `Cargo.lock` and `package-lock.json`.

## Emery Lab

The lab's 3D bench uses **three.js** (MIT License, Copyright © 2010-2024
three.js authors) and its simulated Arduino uses **avr8js** (MIT License,
Copyright (c) 2019-2023 Uri Shaked). Both are bundled into the lab window; their
full licence texts ship in `node_modules/three/LICENSE` and
`node_modules/avr8js/LICENSE`.

The lab's ready projects are compiled against Emery's own mini Arduino core
(`lab-core/`, MIT, part of Emery), not the official Arduino core.

## Arduino AVR toolchain (avr-gcc 7.3.0-atmel3.6.1-arduino7) — not bundled

Emery Lab can compile students' own Arduino code with Arduino's avr-gcc
toolchain (GCC: GPL-3.0 with the GCC Runtime Library Exception; binutils:
GPL-3.0; avr-libc: modified BSD). Emery does not ship these files. It uses a
copy already on the computer (Arduino IDE, PATH), or, only when the user
clicks "Install the compiler", downloads Arduino's original package from
https://downloads.arduino.cc/tools/ and checks its SHA-256 before unpacking it
into %LOCALAPPDATA%\Emery\avr-gcc. Source: https://github.com/arduino/toolchain-avr

## Emery Lab screen font (lab-core/labfont.h)

The 5×7 character shapes come from the npm package oled-font-5x7 1.0.3.

The MIT License (MIT)

Copyright (c) 2014 Suz Hinton

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---

## qrcode-generator 1.4.4 (Emery Lab: the class QR code)

https://github.com/kazuhikoarase/qrcode-generator — MIT License

Copyright (c) 2009 Kazuhiko Arase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

The word "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
