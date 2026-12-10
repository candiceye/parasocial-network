import { supabase } from "./supabase";
import { normalizeLook, type Look } from "../pixel/character";
import type { Pronouns } from "../../shared/copy";
import type { Meter } from "../../shared/health";
import type { CheckInResult } from "./daily-check-in";

export interface DayCount { day: string; done: number | null; total: number }
export interface Member {
  id: string; name: string; pronouns: Pronouns; look: Look | null; slot: number; leaving: boolean;
  ready: boolean; in_ring: boolean; ward_id: string | null; caretaker_id: string | null;
  /** Exact balance for the current user; null for every other resident. */
  dollars: number | null;
  clean: number | null; fed: number | null; tomatoed: boolean; habit_names?: string[]; days: DayCount[];
}
export interface Group { billboard?: string | null; billboard_by?: string | null; id: string; name: string; invite_code: string; creator_id: string; started_on: string | null; current_week: string | null; needs_rollover: boolean }
export interface Me { food?: number; soap?: number; signs?: number; tomatoes: number; id: string; name: string; pronouns: Pronouns; look: Look | null; group_id: string | null; leaving: boolean; reveal_seen_week: string | null }
export interface TownSummary { id: string; name: string; creator_id: string; current_week: string | null; member_count: number; selected: boolean }
/** One caretaker on the weekly leaderboard: the share of the week their ward was doing fine. */
export interface BoardRow { caretaker_id: string; name: string; look: Look | null; ward_id: string; ward_name: string; pct: number; place: number }
/** Tonight's standing, decided at 3am from the week so far. Everyone tied for first wears a crown; one person wears the dunce cap. */
export interface Board { day: string; week_start: string; decided_at: string; rows: BoardRow[]; crown_ids: string[]; dunce_id: string | null }
export type ShopItem = "food" | "soap" | "tomato" | "marker" | "staff";
export type Block = "west" | "east";
/** Today's shop shelf for this town, my locust staffs, and today's swarm if one was sent. */
export interface Shop {
  day: string; stock: Record<ShopItem, { left: number; total: number }>; staffs: number;
  swarm: { block: Block; by_me: boolean; actor_name: string | null; victims: string[] } | null;
}
export interface TownData { economy_version?: number; today: string; week_start: string; me: Me | null; group: Group | null; members: Member[]; last_ring: { caretaker_id: string; ward_id: string }[]; towns?: TownSummary[]; board?: Board | null; shop?: Shop | null }
export interface Habit { id: string; name: string; starts_on: string; ends_on: string | null; position: number }
export interface MemberDay {
  member_id: string; day: string; done: number; total: number;
  habits: { name: string; done: boolean }[];
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export async function getTown(): Promise<TownData> {
  // The leaderboard is optional: the town still loads if it cannot be read.
  const [town, boardResult, shopResult] = await Promise.all([supabase.rpc("pn_town"), supabase.rpc("pn_board").then(r => r, () => null), supabase.rpc("pn_shop").then(r => r, () => null)]);
  const t = check(town) as TownData;
  const board = boardResult && !boardResult.error ? (boardResult.data as Board | null) : null;
  const award = (id: string) => board?.dunce_id === id ? "dunce" as const : board?.crown_ids?.includes(id) ? "crown" as const : undefined;
  const dressed = (id: string, raw: unknown): Look | null => raw ? { ...normalizeLook(raw), ...(award(id) ? { award: award(id) } : {}) } : null;
  // `me.look` stays as saved, because the closet edits it. Residents carry the crown or the cap.
  if (t.me) t.me.look = t.me.look ? normalizeLook(t.me.look) : null;
  t.members = (t.members || []).map(m => ({ ...m, look: dressed(m.id, m.look) }));
  // Optional like the leaderboard: without it the shop simply shows no stock counts.
  t.shop = shopResult && !shopResult.error ? (shopResult.data as Shop | null) : null;
  t.board = board?.rows?.length ? { ...board, rows: board.rows.map(r => ({ ...r, look: dressed(r.caretaker_id, r.look) })) } : null;
  return t;
}

export async function dailyCheckIn(actor: string, day: string, requestId: string): Promise<CheckInResult> {
  return check(await supabase.rpc("daily_check_in", {
    expected_user: actor, expected_day: day, request_id: requestId,
  })) as CheckInResult;
}

export async function getMemberDay(memberId: string, day: string, townId?: string): Promise<MemberDay> {
  const args = { member_id: memberId, on_day: day };
  const result = await supabase.rpc("pn_member_day", { ...args, ...(townId ? { town_id: townId } : {}) });
  // Allow the client and the new RPC signature to roll out in either order.
  if (townId && result.error?.code === "PGRST202") return check(await supabase.rpc("pn_member_day", args)) as MemberDay;
  return check(result) as MemberDay;
}

export interface HistoryEvent {
  id: string;
  kind: "task" | "dirty" | "tomato" | "undo" | "care" | "sign" | "rename" | "locust";
  /** The habit a task or undo was about. Missing on older app data or if the habit is gone. */
  habit_name?: string | null;
  /** task: clean, fed or bux (empty for practice). dirty: clean1, clean0, fed1 or fed0. */
  detail?: "clean" | "fed" | "bux" | "clean1" | "clean0" | "fed1" | "fed0" | "undo" | null;
  actor_id?: string | null;
  actor_name: string;
  actor_look: Look | null;
  target_name: string | null;
  occurred_at: string;
}

export async function fetchHistory(before?: string): Promise<{ events: HistoryEvent[]; nextCursor: string | null }> {
  const page = check(await supabase.rpc("pn_history", { before_cursor: before ?? null })) as {
    events: HistoryEvent[]; nextCursor: string | null;
  };
  return {
    ...page,
    events: page.events.map(event => ({
      ...event, actor_look: event.actor_look ? normalizeLook(event.actor_look) : null,
    })),
  };
}

/** Habits active on a day, plus ones starting later (next week's plan). */
export async function myHabits(): Promise<Habit[]> {
  return check(await supabase.from("habits").select("id,name,starts_on,ends_on,position").order("starts_on").order("position")) as Habit[];
}
export const activeOn = (hs: Habit[], day: string) => hs.filter(h => h.starts_on <= day && (!h.ends_on || h.ends_on > day));

export async function myLogs(from: string, to: string): Promise<{ habit_id: string; day: string }[]> {
  return check(await supabase.from("habit_logs").select("habit_id,day").gte("day", from).lte("day", to)) as { habit_id: string; day: string }[];
}

export interface LogResult {
  changed: boolean; ward: string | null;
  /** The meter this habit raised. Empty for a BUX or practice. */
  improved?: Meter | null; auto?: boolean;
  clean_before?: number; clean?: number; fed_before?: number; fed?: number; splat_cleared?: boolean;
  dollars_before?: number; dollars?: number;
  /** True when the check counted but paid nothing (5 paid checks a day). */
  capped?: boolean;
}
/** Every new check earns 1 BUX, without changing a meter. */
export async function logHabit(habit: string, improves: Meter | null = null): Promise<LogResult> {
  return check(await supabase.rpc("log_habit", { habit, improves })) as LogResult;
}
/** Check off a habit for today or yesterday. Yesterday earns BUX within that day's 5 paid checks. */
export async function logHabitOn(habit: string, day: string): Promise<LogResult> {
  return check(await supabase.rpc("log_habit_on", { habit, on_day: day })) as LogResult;
}
export interface UndoResult {
  changed: boolean; improved?: Meter | null; bux_refunded?: number;
  clean_before?: number | null; clean?: number | null; fed_before?: number | null; fed?: number | null;
  dollars_before?: number; dollars?: number;
}
/** Take back today's check. Costs 1 BUX and the balance may go below zero. */
export async function undoHabit(habit: string, day: string, requestId: string, createdAt: string): Promise<UndoResult> {
  return check(await supabase.rpc("undo_habit", { habit, on_day: day, request_id: requestId, expected_created_at: createdAt })) as UndoResult;
}
export async function habitLogVersion(habit: string, day: string): Promise<string> {
  const row = check(await supabase.from("habit_logs").select("created_at").eq("habit_id", habit).eq("day", day).single());
  if (!row) throw new Error("This habit changed. Refresh and try again.");
  return row.created_at;
}
export const CHOOSE_METER_MESSAGE = "Pick Feed or Clean for this habit.";
// A database rejection is final. A connection error can arrive after the write commits.
export class TomatoRejectedError extends Error {}
function tomatoResult<T>(r: { data: T; error: { code?: string; message: string } | null }): T {
  if (r.error?.code === "P0001") throw new TomatoRejectedError(r.error.message);
  return check(r);
}
export async function buySign(requestId: string, townId?: string): Promise<void> {
  tomatoResult(await supabase.rpc("buy_sign", { request_id: requestId, ...(townId ? { expected_town: townId } : {}) }));
}
export async function useSign(townId: string, message: string, requestId: string): Promise<void> {
  tomatoResult(await supabase.rpc("use_sign", { town_id: townId, message, request_id: requestId }));
}
export async function writeBillboard(townId: string, message: string, requestId: string): Promise<void> {
  tomatoResult(await supabase.rpc("write_billboard", { town_id: townId, message, request_id: requestId }));
}
export async function buyLocustStaff(requestId: string, townId: string): Promise<void> {
  tomatoResult(await supabase.rpc("buy_locust_staff", { request_id: requestId, expected_town: townId }));
}
/** Send the swarm at one block. Resolves false when this exact request had already gone through. */
export async function useLocustStaff(block: Block, requestId: string, townId: string): Promise<boolean> {
  return !!(tomatoResult(await supabase.rpc("use_locust_staff", { block, request_id: requestId, expected_town: townId })) as { changed?: boolean }).changed;
}
export async function buyTomato(requestId: string, townId?: string): Promise<void> {
  tomatoResult(await supabase.rpc("buy_tomato", { request_id: requestId, ...(townId ? { expected_town: townId } : {}) }));
}
export async function throwTomato(targetId: string, requestId: string, townId?: string): Promise<void> {
  const hit = tomatoResult(await supabase.rpc("throw_tomato", { target_id: targetId, request_id: requestId, ...(townId ? { expected_town: townId } : {}) }));
  if (!hit) throw new TomatoRejectedError("They already have a tomato.");
}
export async function setInitialHabits(names: string[]) { check(await supabase.rpc("set_initial_habits", { names })); }
export async function addHabitToday(name: string): Promise<string> { return check(await supabase.rpc("add_habit_today", { habit_name: name })) as string; }
export async function renameHabitToday(habit: string, name: string) { check(await supabase.rpc("rename_habit_today", { habit, new_name: name })); }
export async function submitReview(items: unknown[]) { check(await supabase.rpc("submit_review", { items })); }
export async function createGroup(name: string): Promise<string> { return check(await supabase.rpc("create_group", { group_name: name })) as string; }
export async function joinGroup(code: string): Promise<string> { return check(await supabase.rpc("join_group", { code })) as string; }
export async function renameTown(townId: string, newName: string): Promise<void> {
  check(await supabase.rpc("rename_town", { town_id: townId, new_name: newName }));
}
export async function disbandTown(townId: string, confirmedName: string): Promise<void> {
  check(await supabase.rpc("disband_town", { town_id: townId, confirmed_name: confirmedName }));
}
export async function switchTown(townId: string) { check(await supabase.rpc("pn_switch_town", { town_id: townId })); }
export async function setLeaving(want: boolean) { check(await supabase.rpc("set_leaving", { want })); }

export async function updateProfile(id: string, patch: Partial<{ display_name: string; pronouns: Pronouns; look: Look; reveal_seen_week: string }>) {
  check(await supabase.from("profiles").update(patch).eq("id", id));
}

async function authed(path: string, body: unknown = {}) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}) },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j;
}
export const signUp = (b: { email: string; password: string }) => authed("/api/signup", b);
export const startGroup = () => authed("/api/start");
export const rollover = () => authed("/api/rollover");
export const pushTest = () => authed("/api/push-test");
export const deleteAccount = (confirm: string) => authed("/api/delete-account", { confirm });

export type CareItem = "food" | "soap";
export async function buyCare(item: CareItem, requestId: string, townId?: string): Promise<void> {
  tomatoResult(await supabase.rpc("buy_care", { item, request_id: requestId, ...(townId ? { expected_town: townId } : {}) }));
}
export async function useCare(item: CareItem, targetId: string, week: string, requestId: string, townId?: string): Promise<void> {
  // The server still validates the current week and exact ward after this rollover.
  await rollover();
  tomatoResult(await supabase.rpc("use_care", { item, target_id: targetId, expected_week: week, request_id: requestId, ...(townId ? { expected_town: townId } : {}) }));
}
