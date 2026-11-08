// Melody: a passive buzzer on pin 8 plays "Twinkle, Twinkle, Little Star"
// (a traditional tune). tone() sends a square wave: how many times a second
// the pin goes HIGH is the note you hear (A4 = 440 times a second = 440 Hz).
#include "pitches.h"

const int BUZZER = 8;

// The notes, then how long each one lasts (4 = a quarter note, 2 = a half note).
int melody[] = {
  NOTE_C4, NOTE_C4, NOTE_G4, NOTE_G4, NOTE_A4, NOTE_A4, NOTE_G4,
  NOTE_F4, NOTE_F4, NOTE_E4, NOTE_E4, NOTE_D4, NOTE_D4, NOTE_C4
};
int beats[] = { 4, 4, 4, 4, 4, 4, 2, 4, 4, 4, 4, 4, 4, 2 };
const int NOTES = sizeof(melody) / sizeof(melody[0]);

void setup() {
  Serial.begin(9600);
}

void loop() {
  for (int i = 0; i < NOTES; i++) {
    int ms = 1000 / beats[i];
    Serial.print("Note ");
    Serial.print(i + 1);
    Serial.print(": ");
    Serial.print(melody[i]);
    Serial.println(" Hz");
    tone(BUZZER, melody[i], ms * 9 / 10); // a short gap so two equal notes don't blur
    delay(ms);
  }
  noTone(BUZZER);
  delay(1500); // then play it again
}
