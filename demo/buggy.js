// A tiny shop: adds up the price of the basket.
// There is a bug in here ON PURPOSE, for the Emery demo.
const basket = [
  { name: "apple", price: 5 },
  { name: "bread", price: 25 },
  { name: "milk", price: 20 },
];

let total = 0;
for (let i = 0; i <= basket.length; i++) {
  total += basket[i].price;
}
console.log("Total:", total, "kr");
