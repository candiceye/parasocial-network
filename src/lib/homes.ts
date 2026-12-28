/* The inside of people's homes: the furniture each resident of this town has bought. */
import { supabase } from "./supabase";
import { isFurniture, type Furniture } from "../../shared/furniture";

/** Everyone's furniture in the selected town, by resident. The town still works without it. */
export async function getHomes(): Promise<Record<string, Furniture[]>> {
  const { data, error } = await supabase.rpc("pn_homes");
  if (error || !data || typeof data !== "object") return {};
  const homes: Record<string, Furniture[]> = {};
  for (const [id, items] of Object.entries(data as Record<string, unknown>)) if (Array.isArray(items)) homes[id] = items.filter(isFurniture);
  return homes;
}

/** Buy one piece for your home in this town. Buying something you already own charges nothing. */
export async function buyFurniture(item: Furniture, townId: string | undefined): Promise<void> {
  const { error } = await supabase.rpc("buy_furniture", { item, expected_town: townId ?? null });
  if (error) throw new Error(error.message);
}
