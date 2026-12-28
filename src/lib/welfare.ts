/* Welfare dogs: who they are visiting in this town. */
import { supabase } from "./supabase";
import type { WelfareVisit } from "../../shared/welfare";
export type { WelfareVisit };

/** Today's visits in the selected town. The town still works without them. */
export async function getWelfare(): Promise<WelfareVisit[]> {
  const { data, error } = await supabase.rpc("pn_welfare");
  if (error || !Array.isArray(data)) return [];
  return data as WelfareVisit[];
}
