import { HAIRSTYLES, HATS, HAIR_COLORS, SKINS, OUTFITS, TOP_COLORS, type Look } from "../src/pixel/character.js";

// The URL describes only the artwork, so launchers can fetch it without a session.
export function avatarKey(look: Look, status?: { bars: number; tomatoed: boolean }): string {
  const base = [HAIRSTYLES.indexOf(look.hair), HATS.indexOf(look.hat), HAIR_COLORS.indexOf(look.hairColor),
    SKINS.indexOf(look.skin), OUTFITS.indexOf(look.outfit), TOP_COLORS.indexOf(look.top), Number(look.bag)].join("-");
  return status && (status.bars || status.tomatoed) ? base + "~" + status.bars + Number(status.tomatoed) : base;
}

export function lookFromKey(key: string): Look | null {
  if (!/^\d{1,2}(?:-\d{1,2}){6}(?:~[0-3][01])?$/.test(key)) return null;
  const [h, a, c, s, o, t, b] = key.split("~")[0].split("-").map(Number);
  const look = { hair: HAIRSTYLES[h], hat: HATS[a], hairColor: HAIR_COLORS[c], skin: SKINS[s],
    outfit: OUTFITS[o], top: TOP_COLORS[t], bag: Boolean(b) };
  return b <= 1 && Object.values(look).every(v => v !== undefined) ? look : null;
}

export function avatarAsset(key: string, asset: string) {
  return "/api/avatar?look=" + encodeURIComponent(key) + "&asset=" + asset;
}
