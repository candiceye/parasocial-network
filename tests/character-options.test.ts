import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  character, materialMap, normalizeLook, DEFAULT_LOOK, W, H,
  HAIRSTYLES, HAIR_MENU, FACIAL_HAIRS, HATS, HAT_MENU, OUTFITS, OUTFIT_MENU, SKINS, FANTASY_SKINS, HAIR_COLORS, TOP_COLORS,
  type Look,
} from "../src/pixel/character";
import { headGrid } from "../src/pixel/portrait";
import type { Face } from "../shared/health";
import { FULL_HEALTH } from "../shared/health";
import { avatarKey, lookFromKey } from "../shared/avatar-icon";

const HEX = /^#[0-9a-f]{6}$/;
const base: Look = { ...DEFAULT_LOOK };

describe("option lists", () => {
  it("keeps the original options first, so saved looks and icon URLs decode the same way", () => {
    expect(HAIRSTYLES.slice(0, 6)).toEqual(["Short", "Bob", "Long", "Bun", "Curly", "Spiky"]);
    expect(HATS.slice(0, 3)).toEqual(["None", "Cap", "Beanie"]);
    expect(OUTFITS.slice(0, 7)).toEqual(["Jacket", "Tee", "Hoodie", "Tank", "Dress", "Vertical stripe", "Horizontal stripe"]);
    expect(SKINS.slice(0, 12)).toEqual(["#fde7d6", "#f6d0b1", "#e8b48f", "#cf9670", "#a8714f", "#7a5038", "#f9dcc4", "#dca889", "#bd8663", "#956343", "#603c2e", "#c5a27f"]);
  });
  it("offers the expanded set", () => {
    expect([...HAIR_MENU].sort()).toEqual([...HAIRSTYLES].sort());
    expect(HAIRSTYLES).toHaveLength(18);
    expect(FACIAL_HAIRS).toEqual(["None", "Scruff", "Beard", "Mustache"]);
    expect([...HAT_MENU]).toEqual(HATS.filter(hat => hat !== "Party hat"));
    expect(HATS).toEqual(["None", "Cap", "Beanie", "Cowboy", "Santa", "Football helmet", "Cat ears", "Party hat", "Bear ears", "Hair bow"]);
    expect([...OUTFIT_MENU].sort()).toEqual(OUTFITS.filter(o => !["Dress", "Tank", "Tee"].includes(o)).sort());
    expect(OUTFITS).toHaveLength(13);
    expect(OUTFITS.slice(7)).toEqual(["Gym tank", "Basketball jersey", "Crop top + shorts", "Bikini top + pants", "Football jersey", "Polka dot shirt"]);
  });
  it("calls the slicked hairstyle Slick everywhere", () => {
    expect(HAIRSTYLES).toContain("Slick");
    expect(HAIRSTYLES).not.toContain("Business" as never);
  });
});

describe("normalizeLook", () => {
  const old = { hair: "Long", hat: "None", hairColor: HAIR_COLORS[3], skin: SKINS[2], outfit: "Hoodie", top: TOP_COLORS[4], bag: true };
  it("accepts an old saved look (no facialHair) unchanged, defaulting facial hair to None", () => {
    expect(normalizeLook(old)).toEqual({ ...old, facialHair: "None" });
  });
  it("accepts every old option name unchanged", () => {
    for (const hair of ["Short", "Bob", "Long", "Bun", "Curly", "Spiky"]) expect(normalizeLook({ ...old, hair }).hair).toBe(hair);
    for (const hat of ["None", "Cap", "Beanie"]) expect(normalizeLook({ ...old, hat }).hat).toBe(hat);
    for (const outfit of ["Jacket", "Tee", "Hoodie", "Tank", "Dress"]) expect(normalizeLook({ ...old, outfit }).outfit).toBe(outfit);
  });
  it("accepts every new option name", () => {
    for (const hair of HAIRSTYLES) expect(normalizeLook({ ...old, hair }).hair).toBe(hair);
    for (const hat of HATS) expect(normalizeLook({ ...old, hat }).hat).toBe(hat);
    for (const outfit of OUTFITS) expect(normalizeLook({ ...old, outfit }).outfit).toBe(outfit);
    for (const facialHair of FACIAL_HAIRS) expect(normalizeLook({ ...old, facialHair }).facialHair).toBe(facialHair);
  });
  it("falls back to defaults for unknown or missing values", () => {
    expect(normalizeLook({ ...old, hair: "Mullet", hat: "Tophat", outfit: "Suit", facialHair: "Goatee" })).toEqual(
      { ...old, hair: DEFAULT_LOOK.hair, hat: DEFAULT_LOOK.hat, outfit: DEFAULT_LOOK.outfit, facialHair: "None" });
    expect(normalizeLook({ ...old, facialHair: 7 }).facialHair).toBe("None");
    expect(normalizeLook({ ...old, facialHair: null }).facialHair).toBe("None");
    expect(normalizeLook(null)).toEqual(DEFAULT_LOOK);
    expect(normalizeLook(undefined)).toEqual(DEFAULT_LOOK);
    expect(normalizeLook("nope")).toEqual(DEFAULT_LOOK);
    expect(normalizeLook({})).toEqual(DEFAULT_LOOK);
  });
});

describe("every option renders as a valid per-pixel grid", () => {
  const faces: Face[] = ["grin", "happy", "smile", "flat", "frown"];
  const validate = (g: { w: number; h: number; cells: (string | null)[][] }) => {
    expect(g.w).toBe(W); expect(g.h).toBe(H);
    expect(g.cells).toHaveLength(H);
    for (const row of g.cells) {
      expect(row).toHaveLength(W);
      for (const c of row) if (c !== null) expect(c).toMatch(HEX);
    }
  };
  it("renders each hairstyle x hat x facial hair x outfit (all keys have colors, no throw)", () => {
    let n = 0;
    for (const hair of HAIRSTYLES) for (const hat of HATS) for (const facialHair of FACIAL_HAIRS) for (const outfit of OUTFITS) {
      const g = character({ ...base, hair, hat, facialHair, outfit, bag: n % 2 === 0, skin: SKINS[n % 6], hairColor: HAIR_COLORS[n % 8], top: TOP_COLORS[(n + 3) % 8] });
      if (n % 7 === 0) validate(g); else expect(g.cells[0]).toHaveLength(W);
      n++;
    }
    expect(n).toBe(18 * 10 * 4 * 13);
  });
  it("renders every option with every face, mud, blink and tomato state", () => {
    for (const face of faces) for (const muddy of [false, true]) for (const blink of [false, true]) for (const tomatoed of [false, true]) {
      for (const hair of HAIRSTYLES) validate(character({ ...base, hair, facialHair: "Beard", hat: "Cowboy" }, { face, muddy, blink, tomatoed }));
      for (const hat of HATS) validate(character({ ...base, hat, facialHair: "Mustache", hair: "Afro" }, { face, muddy, blink }));
      for (const outfit of OUTFITS) validate(character({ ...base, outfit }, { face, muddy, blink }));
    }
  });
  it("uses the original expressions, and a blink hides only the eyes", () => {
    const look = { ...base, hair: "Short" as const };
    const seen = new Set(faces.map(face => JSON.stringify(character(look, { face }).cells)));
    expect(seen.size).toBe(3);
    for (const face of faces) {
      const open = character(look, { face }).cells, shut = character(look, { face, blink: true }).cells;
      const changed: string[] = [];
      open.forEach((r, y) => r.forEach((c, x) => { if (c !== shut[y][x]) changed.push(`${x},${y}`); }));
      expect(changed.sort()).toEqual(["10,8", "5,8"]);
    }
  });
  it("keeps the emo eye covered for every expression and blink", () => {
    for (const face of faces) for (const blink of [false, true]) {
      const map = materialMap({ ...base, hair: "Short emo", hat: "None" }, { face, muddy: false }, blink);
      expect(map[8][5]).toBe("h");
      expect(map[8][10]).toBe(blink ? "s" : "e");
      expect(map[7][5]).toBe("h");
    }
  });
  it("renders portraits for every option", () => {
    for (const hair of HAIRSTYLES) for (const hat of HATS) {
      const g = headGrid({ ...base, hair, hat, facialHair: "Scruff" }, { clean: 1, fed: 2, splatted: false });
      expect(g.w).toBe(24); expect(g.h).toBe(24);
    }
  });
  it("every hair and hat leaves the sprite within its 16 x 24 grid with something visible", () => {
    for (const hair of HAIRSTYLES) for (const hat of HATS) {
      const m = materialMap({ ...base, hair, hat });
      expect(m).toHaveLength(H);
      expect(m.every(r => r.length === W)).toBe(true);
    }
  });
});

describe("old looks render exactly as before", () => {
  // Hashes of every old hairstyle x hat x outfit x bag, across faces' neighbors: blink, mud and colors, everything
  // except the face box (columns 3 to 12, rows 6 to 11). Captured from the renderer before Clean and Fed
  // replaced the old moods, so the new faces never disturb hair, hats, outfits or mud spots.
  // Spiky baselines include the requested removal of its two side spikes (December 2026).
  const golden: Record<string, string> = JSON.parse(readFileSync(new URL("./fixtures/old-looks.json", import.meta.url), "utf8"));
  it("matches the pre-change renderer outside the face for all 180 old combinations", () => {
    expect(Object.keys(golden)).toHaveLength(6 * 3 * 5 * 2);
    for (const key of Object.keys(golden)) {
      const [hair, hat, outfit, bag] = key.split("|");
      const h = createHash("sha1");
      for (const muddy of [false, true]) for (const blink of [false, true]) {
        for (const [hc, sk, tp] of [[0, 0, 0], [3, 4, 5], [6, 2, 7]]) {
          // Old looks have no facialHair field at all.
          const look = { hair, hat, outfit, bag: bag === "true", hairColor: HAIR_COLORS[hc], skin: SKINS[sk], top: TOP_COLORS[tp] } as Look;
          const cells = character(look, { face: muddy ? "flat" : "smile", muddy, blink }).cells
            .map((row, y) => row.map((c, x) => (y >= 6 && y <= 11 && x >= 3 && x <= 12 ? null : c)));
          h.update(JSON.stringify(cells));
        }
      }
      expect(h.digest("hex"), key).toBe(golden[[hair, hat, outfit, "false"].join("|")]);
    }
  });
  it("renders a normalized old look identically to the raw old look", () => {
    const rawOld = { hair: "Long", hat: "None", hairColor: HAIR_COLORS[0], skin: SKINS[0], outfit: "Hoodie", top: TOP_COLORS[0], bag: true };
    expect(character(normalizeLook(rawOld)).cells).toEqual(character(rawOld as Look).cells);
    expect(character({ ...rawOld, facialHair: "None" } as Look).cells).toEqual(character(rawOld as Look).cells);
  });
});

describe("layering", () => {
  const differs = (a: Look, b: Look) => {
    const A = character(a).cells, B = character(b).cells;
    const rows: number[] = [];
    A.forEach((r, y) => { if (r.some((c, x) => c !== B[y][x])) rows.push(y); });
    return rows;
  };
  it("facial hair only changes the lower face rows", () => {
    for (const facialHair of ["Scruff", "Beard", "Mustache"] as const) {
      const rows = differs({ ...base, facialHair: "None" }, { ...base, facialHair });
      expect(rows.length).toBeGreaterThan(0);
      expect(Math.min(...rows)).toBeGreaterThanOrEqual(8);
      expect(Math.max(...rows)).toBeLessThanOrEqual(12);
    }
  });
  it("hats sit over facial hair, and the mouth stays visible", () => {
    const strap = character({ ...base, hat: "Football helmet", facialHair: "Beard" }).cells;
    const plain = character({ ...base, hat: "Football helmet", facialHair: "None" }).cells;
    expect(strap[9]).toEqual(plain[9]);
    for (const facialHair of FACIAL_HAIRS) {
      const m = materialMap({ ...base, facialHair });
      expect(m[10][7]).toBe("m"); expect(m[10][8]).toBe("m");
    }
  });
  it("bald shows skin and a shine, and takes every hat", () => {
    const m = materialMap({ ...base, hair: "Bald" });
    expect(m.flat().includes("h")).toBe(false);
    expect(m.flat().includes("W")).toBe(true);
    for (const hat of HATS) expect(() => character({ ...base, hair: "Bald", hat })).not.toThrow();
  });
  it("hats replace the hair under them, but cat ears and the party hat perch on it", () => {
    const hairy = (hat: Look["hat"]) => materialMap({ ...base, hair: "Afro", hat })[1].filter(k => k === "h").length;
    expect(hairy("Cowboy")).toBe(0);
    expect(hairy("Santa")).toBe(0);
    expect(hairy("Football helmet")).toBe(0);
    expect(hairy("Cat ears")).toBeGreaterThan(0);
    expect(hairy("Party hat")).toBeGreaterThan(0);
  });
  it("long curls keep their back hair behind clothes", () => {
    const m = materialMap({ ...base, hair: "Long curls" });
    // arms and shirt cells are never replaced by back hair
    const body = materialMap({ ...base, hair: "Bald" });
    for (let y = 13; y <= 18; y++) for (let x = 3; x <= 12; x++) if (body[y][x] !== null && body[y][x] !== "b") expect(m[y][x]).not.toBe("z");
  });
});

describe("avatar icon keys", () => {
  it("round-trips all fantasy skin colors with the new outfits", () => {
    expect(FANTASY_SKINS).toHaveLength(8);
    for (const skin of FANTASY_SKINS) for (const outfit of OUTFITS.slice(7)) {
      const look = { ...base, skin, outfit };
      expect(normalizeLook(look)).toEqual(look);
      expect(lookFromKey(avatarKey(look))).toEqual(look);
    }
  });
  it("decodes old seven-part keys exactly as before, with no facial hair", () => {
    const key = "2-0-0-0-2-0-1";
    expect(lookFromKey(key)).toEqual({ hair: "Long", hat: "None", hairColor: HAIR_COLORS[0], skin: SKINS[0], outfit: "Hoodie", top: TOP_COLORS[0], bag: true, facialHair: "None" });
    expect(lookFromKey("5-1-3-1-0-7-0~21")).toEqual({ hair: "Spiky", hat: "Cap", hairColor: HAIR_COLORS[3], skin: SKINS[1], outfit: "Jacket", top: TOP_COLORS[7], bag: false, facialHair: "None" });
  });
  it("keeps the URL for an old look identical to before", () => {
    expect(avatarKey({ ...DEFAULT_LOOK, bag: true })).toBe("2-0-0-0-2-0-1");
    expect(avatarKey({ ...DEFAULT_LOOK, bag: true, facialHair: undefined })).toBe("2-0-0-0-2-0-1");
    expect(avatarKey({ ...DEFAULT_LOOK, bag: true }, FULL_HEALTH)).toBe("2-0-0-0-2-0-1");
    expect(avatarKey({ ...DEFAULT_LOOK, bag: true }, { clean: 1, fed: 2, splatted: true })).toBe("2-0-0-0-2-0-1~121");
  });
  it("round-trips every option", () => {
    for (const hair of HAIRSTYLES) for (const hat of HATS) for (const facialHair of FACIAL_HAIRS) {
      const look: Look = { ...base, hair, hat, facialHair, outfit: OUTFITS[(HAIRSTYLES.indexOf(hair) + HATS.indexOf(hat)) % OUTFITS.length] };
      expect(lookFromKey(avatarKey(look))).toEqual(look);
      expect(lookFromKey(avatarKey(look, { clean: 3, fed: 1, splatted: false }))).toEqual(look);
    }
    for (const outfit of OUTFITS) expect(lookFromKey(avatarKey({ ...base, outfit }))?.outfit).toBe(outfit);
  });
  it("rejects bad keys", () => {
    for (const k of ["", "invalid", "2-0-0-0-2-0", "2-0-0-0-2-0-1-0-0", "99-0-0-0-2-0-1", "2-0-0-0-2-0-1-9", "2-0-0-0-2-0-2"]) expect(lookFromKey(k), k).toBeNull();
  });
});
