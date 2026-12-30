/* What goes inside a home. Everything is bought with BUX in the furniture shop, which only opens
   inside your own home. Every home starts with a mattress on the floor, walls in the house's own
   color and a wooden floor.
   Most things have one fixed spot. A few spots can hold one of several things (the rug, the bedside
   lamp, the sofa, the wall and the floor): you keep everything you buy and choose which one is out.
   Walls and floors are free for everyone: nothing to buy, just pick one.
   Prices and spots are mirrored by pn_furniture_price and pn_furniture_slot in SQL
   (tests/room.test.ts keeps them equal). */
export type FurnitureKind = "furniture" | "pet" | "wall" | "floor";
/** A spot that holds one thing at a time. */
export type FurnitureSlot = "wall" | "floor" | "rug" | "bedside" | "sofa";
export const FURNITURE = [
  { id: "plant", kind: "furniture", slot: null, name: "Plant", about: "Needs no watering.", price: 2 },
  { id: "picture", kind: "furniture", slot: null, name: "Framed heart", about: "Hangs on the wall.", price: 2 },
  { id: "rug", kind: "furniture", slot: "rug", name: "Rug", about: "In your home's accent color.", price: 3 },
  { id: "rug_check", kind: "furniture", slot: "rug", name: "Checkered rug", about: "Cream and olive, with an orange edge and a lilac edge.", price: 4 },
  { id: "lamp", kind: "furniture", slot: "bedside", name: "Bedside table and lamp", about: "Two drawers and a shade lamp.", price: 3 },
  { id: "lamp_globe", kind: "furniture", slot: "bedside", name: "Bedside table and globe lamp", about: "Two drawers and a frosted glass ball.", price: 4 },
  { id: "shelf", kind: "furniture", slot: null, name: "Bookshelf", about: "Four books and a gold cup.", price: 4 },
  { id: "bed", kind: "furniture", slot: null, name: "Bed frame and blanket", about: "Gets the mattress off the floor.", price: 5 },
  { id: "lamp_donut", kind: "furniture", slot: null, name: "Donut wall lamp", about: "Orange glass, over the bed.", price: 5 },
  { id: "tank", kind: "furniture", slot: null, name: "Fish tank", about: "One small fish, on a cabinet.", price: 6 },
  { id: "lamp_floor", kind: "furniture", slot: null, name: "Three globe floor lamp", about: "Three glass balls on a tall stand.", price: 8 },
  { id: "sofa_curvy", kind: "furniture", slot: "sofa", name: "Curvy sofa", about: "Soft, round and off-white.", price: 12 },
  { id: "sofa_low", kind: "furniture", slot: "sofa", name: "Low sofa", about: "Deep and beige, on thin legs.", price: 12 },
  { id: "sofa_cord", kind: "furniture", slot: "sofa", name: "Corduroy sofa", about: "Chunky and olive green.", price: 12 },
  { id: "tv", kind: "furniture", slot: null, name: "TV", about: "Five channels. Tap it to turn it on and off.", price: 12 },
  { id: "luigi", kind: "furniture", slot: null, name: "Luigi", about: "A little chef statue. Very fancy.", price: 50 },
  { id: "cat", kind: "pet", slot: null, name: "Orange cat", about: "Sits on your floor.", price: 8 },
  { id: "cat_black", kind: "pet", slot: null, name: "Black cat", about: "Sits on your bed.", price: 8 },
  { id: "cat_grey", kind: "pet", slot: null, name: "Grey cat", about: "Sits in the window.", price: 8 },
  { id: "cat_siamese", kind: "pet", slot: null, name: "Siamese cat", about: "Sits behind you.", price: 8 },
  { id: "cat_tabby", kind: "pet", slot: null, name: "Tabby cat", about: "Striped, with white paws. Sits at the back.", price: 8 },
  { id: "dog_golden", kind: "pet", slot: null, name: "Golden dog", about: "Sits at your feet.", price: 10 },
  { id: "dog_shepherd", kind: "pet", slot: null, name: "German shepherd", about: "Sits beside you.", price: 10 },
  { id: "dog_brown", kind: "pet", slot: null, name: "Brown dog", about: "Waits by the door.", price: 10 },
  { id: "dog_wiener", kind: "pet", slot: null, name: "Wiener dog", about: "Long and low, out front.", price: 10 },
  { id: "dog_maltipoo", kind: "pet", slot: null, name: "Maltipoo", about: "Sits on the sofa.", price: 10 },
  { id: "wall_cream", kind: "wall", slot: "wall", name: "Cream paint", about: "Warm and plain.", price: 0 },
  { id: "wall_sky", kind: "wall", slot: "wall", name: "Sky blue paint", about: "Cool and plain.", price: 0 },
  { id: "wall_rose", kind: "wall", slot: "wall", name: "Rose paint", about: "Soft pink.", price: 0 },
  { id: "wall_stripes", kind: "wall", slot: "wall", name: "Striped wallpaper", about: "In your house's color.", price: 0 },
  { id: "wall_dots", kind: "wall", slot: "wall", name: "Dotted wallpaper", about: "In your house's color.", price: 0 },
  { id: "floor_dark", kind: "floor", slot: "floor", name: "Dark wood floor", about: "Walnut planks.", price: 0 },
  { id: "floor_tile", kind: "floor", slot: "floor", name: "Checkered tile", about: "Cream and blue.", price: 0 },
  { id: "floor_carpet", kind: "floor", slot: "floor", name: "Carpet", about: "In your home's accent color.", price: 0 },
] as const satisfies readonly { id: string; kind: FurnitureKind; slot: FurnitureSlot | null; name: string; about: string; price: number }[];
export type Furniture = (typeof FURNITURE)[number]["id"];
export const isFurniture = (x: unknown): x is Furniture => FURNITURE.some(f => f.id === x);
export const kindOf = (id: Furniture): FurnitureKind => FURNITURE.find(f => f.id === id)!.kind;
export const slotOf = (id: Furniture): FurnitureSlot | null => FURNITURE.find(f => f.id === id)!.slot;
/** What every home has before anything is bought. */
export const DEFAULT_STYLE = { wall: { name: "House color", about: "Matches your house outside." }, floor: { name: "Wood planks", about: "What every home starts with." } } as const;
/** How many channels the TV has. 0 means it is off. */
export const TV_CHANNELS = 5;

/** Where its owner set one thing down: where its back corner is on the floor (in floor tiles), and whether it
    is turned to face the other way. Anything left out is the way it came. */
export interface Spot { at?: [number, number]; turn?: boolean }
/** One thing as it is drawn: where it is, and the color its owner gave it. */
export interface Placement extends Spot { color?: string }
export type HomeLayout = Partial<Record<Furniture, Placement>>;
/** The name a thing's place is kept under. Things that share a spot (the rugs, the bedside lamps, the sofas)
    share one place, so a different sofa stands where the last one stood. Mirrored by pn_furniture_spot in SQL. */
export const spotOf = (id: Furniture): string => { const slot = slotOf(id); return slot && slot !== "wall" && slot !== "floor" ? slot : id; };
/** Furniture can be recolored once it is yours. Pets, walls and floors cannot. */
export const canRecolor = (id: Furniture): boolean => kindOf(id) === "furniture";
export const isColor = (x: unknown): x is string => typeof x === "string" && /^#[0-9a-f]{6}$/.test(x);
/** The colors a piece of furniture can be changed to once it is yours. Changing is free.
    They are the colors real furniture comes in: linens, leathers and woods first, then the accents. With the
    color it came in, they fill two rows of nine on a phone. */
export const FURNITURE_COLORS = [
  "#f6eedd", // ivory
  "#decdb1", // oatmeal
  "#b8b2a8", // warm grey
  "#c9955c", // camel
  "#8a5f41", // walnut
  "#4a4850", // charcoal
  "#44608a", // navy
  "#a9c6dc", // powder blue
  "#ecb7ab", // blush
  "#cf7355", // terracotta
  "#b04f47", // brick red
  "#ec8b3f", // orange
  "#deab45", // mustard
  "#abbc99", // sage
  "#3b7359", // forest green
  "#3d878a", // teal
  "#b9a2c8", // mauve
] as const;

/** One home: everything its owner has bought (oldest first), which thing is out in each shared spot, what the TV
    shows, where things were moved to (by `spotOf`), and the colors furniture was changed to. */
export interface HomeState {
  items: Furniture[]; uses: Partial<Record<FurnitureSlot, Furniture>>; tv: number;
  spots?: Partial<Record<string, Spot>>; colors?: Partial<Record<Furniture, string>>;
}
export const EMPTY_HOME: HomeState = { items: [], uses: {}, tv: 0 };

/** The thing that is out in a shared spot: the owner's choice if they own it, otherwise the newest one
    they bought. Walls and floors are free, so any choice counts, and no choice means the default (null). */
export function inUse(home: HomeState, slot: FurnitureSlot): Furniture | null {
  const chosen = home.uses[slot], free = slot === "wall" || slot === "floor";
  if (chosen && slotOf(chosen) === slot && (free || home.items.includes(chosen))) return chosen;
  if (free) return null;
  return home.items.filter(id => slotOf(id) === slot).at(-1) ?? null;
}
/** What to draw: everything with its own spot, plus the one thing that is out in each shared spot, and where
    the owner moved things and what colors they gave them. The mattress every home starts with moves as the bed. */
export function arranged(home: HomeState): { own: Furniture[]; wall: Furniture | null; floor: Furniture | null; tv: number; layout: HomeLayout } {
  const own = home.items.filter(id => { const slot = slotOf(id); return !slot || (slot !== "wall" && slot !== "floor" && inUse(home, slot) === id); });
  const layout: HomeLayout = {};
  for (const id of new Set<Furniture>(["bed", ...own])) {
    const spot = home.spots?.[spotOf(id)], color = home.colors?.[id];
    if (spot || color) layout[id] = { ...spot, ...(color ? { color } : {}) };
  }
  return { own, wall: inUse(home, "wall"), floor: inUse(home, "floor"), tv: own.includes("tv") ? home.tv : 0, layout };
}
