/* The inside of people's homes: what each resident of this town has bought, what they have out, their TV,
   where they moved things and the colors they gave them. */
import { supabase } from "./supabase";
import { isColor, isFurniture, type Furniture, type FurnitureSlot, type HomeState, type Spot } from "../../shared/furniture";

function fail(error: { message: string } | null) { if (error) throw new Error(error.message); }

/** Every home in the selected town, by resident. The town still works without it. */
export async function getHomes(): Promise<Record<string, HomeState>> {
  const { data, error } = await supabase.rpc("pn_home_states");
  if (error || !data || typeof data !== "object") return {};
  const homes: Record<string, HomeState> = {};
  for (const [id, raw] of Object.entries(data as Record<string, { items?: unknown; uses?: unknown; tv?: unknown; spots?: unknown; colors?: unknown }>)) {
    const uses: HomeState["uses"] = {}, spots: NonNullable<HomeState["spots"]> = {}, colors: NonNullable<HomeState["colors"]> = {};
    for (const [slot, item] of Object.entries((raw?.uses ?? {}) as Record<string, unknown>)) if (isFurniture(item)) uses[slot as FurnitureSlot] = item;
    for (const [key, spot] of Object.entries((raw?.spots ?? {}) as Record<string, { at?: unknown; turn?: unknown } | null>)) {
      const at = spot?.at;
      if (Array.isArray(at) && at.length === 2 && at.every(v => typeof v === "number" && Number.isFinite(v))) spots[key] = { at: [at[0], at[1]], turn: spot?.turn === true };
    }
    for (const [item, color] of Object.entries((raw?.colors ?? {}) as Record<string, unknown>)) if (isFurniture(item) && isColor(color)) colors[item] = color;
    homes[id] = { items: Array.isArray(raw?.items) ? raw.items.filter(isFurniture) : [], uses, tv: Number.isInteger(raw?.tv) ? (raw.tv as number) : 0, spots, colors };
  }
  return homes;
}

/** Set one of your things down somewhere else in your home, facing either way. `spot` is its `spotOf` name. */
export async function placeFurniture(spot: string, to: Spot, townId: string | undefined): Promise<void> {
  fail((await supabase.rpc("place_furniture", { spot, at_i: to.at![0], at_j: to.at![1], turned: !!to.turn, expected_town: townId ?? null })).error);
}

/** Change the color of a piece of furniture you own. It is free. Null goes back to the color it came in. */
export async function colorFurniture(item: Furniture, color: string | null, townId: string | undefined): Promise<void> {
  fail((await supabase.rpc("color_furniture", { item, color, expected_town: townId ?? null })).error);
}

/** Buy one thing for your home in this town. Buying something you already own charges nothing. */
export async function buyFurniture(item: Furniture, townId: string | undefined): Promise<void> {
  fail((await supabase.rpc("buy_furniture", { item, expected_town: townId ?? null })).error);
}

/** Put one of your things out in its spot. Null goes back to the default wall or floor. */
export async function useFurniture(slot: FurnitureSlot, item: Furniture | null, townId: string | undefined): Promise<void> {
  fail((await supabase.rpc("use_furniture", { slot, item, expected_town: townId ?? null })).error);
}

/** Press the TV's one button. Resolves to what it shows now: 0 is off, 1 to 5 a channel. */
export async function switchTv(townId: string | undefined): Promise<number> {
  const { data, error } = await supabase.rpc("switch_tv", { expected_town: townId ?? null });
  fail(error);
  return Number(data) || 0;
}
