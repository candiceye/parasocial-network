import { HAIRSTYLES, FACIAL_HAIRS, HATS, HAIR_COLORS, SKINS, OUTFITS, TOP_COLORS, type Look } from "../src/pixel/character.js";

// The URL describes only the artwork, so launchers can fetch it without a session.
// Seven numbers are the original format. An eighth (facial hair) is added only when
// it is not "None", so URLs for older looks stay exactly the same.
export function avatarKey(look: Look, status?: { bars: number; tomatoed: boolean }): string {
  const parts = [HAIRSTYLES.indexOf(look.hair), HATS.indexOf(look.hat), HAIR_COLORS.indexOf(look.hairColor),
    SKINS.indexOf(look.skin), OUTFITS.indexOf(look.outfit), TOP_COLORS.indexOf(look.top), Number(look.bag)];
  const facial = FACIAL_HAIRS.indexOf(look.facialHair ?? "None");
  if (facial > 0) parts.push(facial);
  const base = parts.join("-");
  return status && (status.bars || status.tomatoed) ? base + "~" + status.bars + Number(status.tomatoed) : base;
}

export function lookFromKey(key: string): Look | null {
  if (!/^\d{1,2}(?:-\d{1,2}){6,7}(?:~[0-3][01])?$/.test(key)) return null;
  const [h, a, c, s, o, t, b, f = 0] = key.split("~")[0].split("-").map(Number);
  const look = { hair: HAIRSTYLES[h], hat: HATS[a], hairColor: HAIR_COLORS[c], skin: SKINS[s],
    outfit: OUTFITS[o], top: TOP_COLORS[t], bag: Boolean(b), facialHair: FACIAL_HAIRS[f] };
  return b <= 1 && Object.values(look).every(v => v !== undefined) ? look : null;
}

export function avatarAsset(key: string, asset: string) {
  return "/api/avatar?look=" + encodeURIComponent(key) + "&asset=" + asset;
}
