/* Prints the TypeScript health rules for every reachable state, as JSON.
   tests/health_local.py runs this and compares it with the SQL functions. */
import { applyHabit, canThrowTomato, drain, habitEffect, throwTomato, undoHabit, type Health, type Meter } from "../shared/health";

const attempt = <T,>(f: () => T): T | null => { try { return f(); } catch { return null; } };
const key = (h: Health | null) => (h ? [h.clean, h.fed, h.splatted] : null);

const rows = [];
for (let clean = 0; clean <= 3; clean++) for (let fed = 0; fed <= 3; fed++) for (const splatted of [false, true]) {
  if (splatted && clean === 3) continue;                       // a splat always means Clean is below 3
  const h: Health = { clean, fed, splatted };
  const e = habitEffect(h);
  rows.push({
    state: [clean, fed, splatted],
    effect: e.kind === "meter" ? e.meter : e.kind,
    after_clean: key(attempt(() => applyHabit(h, "clean" as Meter))),
    after_fed: key(attempt(() => applyHabit(h, "fed" as Meter))),
    drain: [1, 2, 3].map(days => key(drain(h, days))),
    undo_clean: key(undoHabit(h, "clean")),
    undo_fed: key(undoHabit(h, "fed")),
    can_throw: canThrowTomato(h),
    after_throw: key(attempt(() => throwTomato(h))),
  });
}
console.log(JSON.stringify(rows));
