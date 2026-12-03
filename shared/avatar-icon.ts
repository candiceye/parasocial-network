import type { Health } from "./health.js";
import { HAIRSTYLES, FACIAL_HAIRS, HATS, HAIR_COLORS, SKINS, OUTFITS, TOP_COLORS, BOTTOMS, HAT_COLOR_OPTIONS, BOTTOM_COLORS, SHOE_COLORS, type Look } from "../src/pixel/character.js";

// The URL describes only the artwork, so launchers can fetch it without a session.
// Seven numbers are the original format. An eighth (facial hair) is added only when
// it is not "None", so URLs for older looks stay exactly the same.
/* A status suffix `~CFS` says Clean, Fed (0 to 3 each) and splat (0 or 1). Full health is the default and adds nothing.
   The older `~BT` form (bars 0 to 3, tomato 0 or 1) still decodes, to the nearest new health. */
export function avatarKey(look: Look, health?: Health | null): string {
  const parts = [HAIRSTYLES.indexOf(look.hair), HATS.indexOf(look.hat), HAIR_COLORS.indexOf(look.hairColor),
    SKINS.indexOf(look.skin), OUTFITS.indexOf(look.outfit), TOP_COLORS.indexOf(look.top), Number(look.bag)];
  const facial = FACIAL_HAIRS.indexOf(look.facialHair ?? "None");
  if (facial > 0) parts.push(facial);
  // Optional independent pieces: hex colors avoid tying these new colors to palette order.
  const footwear = look.shoes !== undefined || look.shoeColor
    ? `.${look.shoes === undefined ? 0 : look.shoes ? 1 : 2}.${look.shoeColor?.slice(1) ?? "0"}` : "";
  const pieces = look.hatColor || look.bottom || look.bottomColor || footwear
    ? `!${look.hatColor?.slice(1) ?? "0"}.${look.bottom ? BOTTOMS.indexOf(look.bottom) + 1 : 0}.${look.bottomColor?.slice(1) ?? "0"}${footwear}` : "";
  const base = parts.join("-") + pieces;
  return health && (health.clean < 3 || health.fed < 3 || health.splatted) ? base + "~" + health.clean + health.fed + Number(health.splatted) : base;
}

export function healthFromKey(key: string): Health | null {
  const flags = key.split("~")[1];
  if (!flags) return null;
  if (flags.length === 3) return { clean: Number(flags[0]), fed: Number(flags[1]), splatted: flags[2] === "1" };
  const bars = Number(flags[0]);                       // old form
  return { clean: Math.max(0, 3 - bars), fed: bars >= 2 ? 1 : 3, splatted: flags[1] === "1" };
}

export function lookFromKey(key: string): Look | null {
  if (!/^\d{1,2}(?:-\d{1,2}){6,7}(?:!(?:[a-f0-9]{6}|0)\.[0-5]\.(?:[a-f0-9]{6}|0)(?:\.[012]\.(?:[a-f0-9]{6}|0))?)?(?:~(?:[0-3][01]|[0-3][0-3][01]))?$/.test(key)) return null;
  const [base, pieces] = key.split("~")[0].split("!");
  const [h, a, c, s, o, t, b, f = 0] = base.split("-").map(Number);
  const look: Look = { hair: HAIRSTYLES[h], hat: HATS[a], hairColor: HAIR_COLORS[c], skin: SKINS[s],
    outfit: OUTFITS[o], top: TOP_COLORS[t], bag: Boolean(b), facialHair: FACIAL_HAIRS[f] };
  if (b > 1 || Object.values(look).some(v => v === undefined)) return null;
  if (pieces) {
    const [hat, bottom, color, shoes = "0", shoeColor = "0"] = pieces.split(".");
    if (hat !== "0") {
      if (!HAT_COLOR_OPTIONS.includes(`#${hat}`)) return null;
      look.hatColor = `#${hat}`;
    }
    if (bottom !== "0") {
      look.bottom = BOTTOMS[Number(bottom) - 1];
      if (!look.bottom) return null;
    }
    if (shoes !== "0") look.shoes = shoes === "1";
    if (shoeColor !== "0") {
      if (!SHOE_COLORS.includes(`#${shoeColor}`)) return null;
      look.shoeColor = `#${shoeColor}`;
    }
    if (color !== "0") {
      if (!BOTTOM_COLORS.includes(`#${color}`)) return null;
      look.bottomColor = `#${color}`;
    }
  }
  return look;
}

export function avatarAsset(key: string, asset: string) {
  return "/api/avatar?look=" + encodeURIComponent(key) + "&asset=" + asset + "&v=2";
}
