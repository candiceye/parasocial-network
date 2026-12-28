/* Furniture for the inside of a home. Bought with BUX in the furniture shop, which only opens
   inside your own home. Each piece has one fixed spot. Everyone starts with a mattress on the floor.
   Prices are mirrored by pn_furniture_price in SQL (tests/room.test.ts keeps the two equal). */
export const FURNITURE = [
  { id: "plant", name: "Plant", about: "Needs no watering.", price: 2 },
  { id: "picture", name: "Framed heart", about: "Hangs by the window.", price: 2 },
  { id: "rug", name: "Rug", about: "In your home's accent color.", price: 3 },
  { id: "lamp", name: "Bedside lamp", about: "On a little table by the bed.", price: 3 },
  { id: "shelf", name: "Bookshelf", about: "Four books and a gold cup.", price: 4 },
  { id: "bed", name: "Bed frame and blanket", about: "Gets the mattress off the floor.", price: 5 },
  { id: "tank", name: "Fish tank", about: "One small fish.", price: 6 },
  { id: "cat", name: "Cat", about: "Sits on your floor.", price: 8 },
] as const;
export type Furniture = (typeof FURNITURE)[number]["id"];
export const isFurniture = (x: unknown): x is Furniture => FURNITURE.some(f => f.id === x);
