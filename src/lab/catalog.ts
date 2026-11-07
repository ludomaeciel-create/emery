// The parts shelf: every part a student can put on the bench, by category,
// with a typical price and words to find it by. Every item here is simulated:
// it plugs in, it shows up on the meter, the schematic and the shopping list.

import type { LinkedType, PlacedType } from "./model";

export type Category = "boards" | "lights" | "inputs" | "sensors" | "passive" | "sound" | "wires";
export const CATEGORIES: Category[] = ["boards", "lights", "inputs", "sensors", "passive", "sound", "wires"];

export interface CatalogItem {
  /** Stable id (used for "Recent"). */
  id: string;
  cat: Category;
  type: PlacedType | LinkedType;
  color?: string;
  ohms?: number;
  /** Typical online price, US dollars. */
  price: number;
  /** Extra words to search by (any language). */
  tags: string;
}

const led = (id: string, color: string, tags: string): CatalogItem => ({ id, cat: "lights", type: "led", color, price: 0.05, tags: `led diode lumière taa light ${tags}` });
const res = (ohms: number, tags = ""): CatalogItem => ({ id: `r${ohms}`, cat: "passive", type: "resistor", ohms, price: 0.02, tags: `resistor résistance kipinga ohm ${ohms} ${ohms >= 1000 ? `${ohms / 1000}k` : ""} ${tags}` });

export const CATALOG: CatalogItem[] = [
  { id: "uno", cat: "boards", type: "uno", price: 8, tags: "arduino uno r3 atmega328p board carte bodi microcontroller" },
  { id: "breadboard", cat: "boards", type: "breadboard", price: 2.5, tags: "breadboard plaque d'essai ubao 400 points" },
  led("led-red", "#FF3B4E", "red rouge nyekundu"),
  led("led-yellow", "#FFC21A", "yellow jaune njano"),
  led("led-green", "#22D36F", "green vert kijani"),
  led("led-blue", "#3A8DDE", "blue bleu bluu"),
  led("led-white", "#F4F4F4", "white blanc nyeupe"),
  { id: "button", cat: "inputs", type: "button", price: 0.1, tags: "push button bouton poussoir kitufe switch tactile" },
  { id: "pot", cat: "inputs", type: "pot", price: 0.6, tags: "potentiometer potentiomètre knob bouton rotatif 10k variable resistor" },
  { id: "ldr", cat: "sensors", type: "ldr", price: 1, tags: "light sensor ldr photoresistor capteur lumière kihisi mwanga" },
  { id: "pir", cat: "sensors", type: "pir", price: 2, tags: "motion sensor pir hc-sr501 mouvement mwendo infrared" },
  { id: "mic", cat: "sensors", type: "mic", price: 1.5, tags: "sound sensor microphone ky-038 son sauti clap" },
  res(100),
  res(220, "led"),
  res(330),
  res(1000),
  res(4700),
  res(10000, "pull-up pullup"),
  { id: "buzzer", cat: "sound", type: "buzzer", price: 0.5, tags: "active buzzer beeper buzzer sonnerie kengele sound son alarm" },
  { id: "wire", cat: "wires", type: "wire", price: 0.05, tags: "jumper wire fil câble waya dupont male" },
];

export function findItem(id: string): CatalogItem | undefined {
  return CATALOG.find((i) => i.id === id);
}
