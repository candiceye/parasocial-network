/* The inside of people's homes: what each resident of this town has bought, what they have out, and their TV. */
import { supabase } from "./supabase";
import { isFurniture, type Furniture, type FurnitureSlot, type HomeState } from "../../shared/furniture";

function fail(error: { message: string } | null) { if (error) throw new Error(error.message); }

/** Every home in the selected town, by resident. The town still works without it. */
export async function getHomes(): Promise<Record<string, HomeState>> {
  const { data, error } = await supabase.rpc("pn_home_states");
  if (error || !data || typeof data !== "object") return {};
  const homes: Record<string, HomeState> = {};
  for (const [id, raw] of Object.entries(data as Record<string, { items?: unknown; uses?: unknown; tv?: unknown }>)) {
    const uses: HomeState["uses"] = {};
    for (const [slot, item] of Object.entries((raw?.uses ?? {}) as Record<string, unknown>)) if (isFurniture(item)) uses[slot as FurnitureSlot] = item;
    homes[id] = { items: Array.isArray(raw?.items) ? raw.items.filter(isFurniture) : [], uses, tv: Number.isInteger(raw?.tv) ? (raw.tv as number) : 0 };
  }
  return homes;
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
