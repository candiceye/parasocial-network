/* Weekly care ring: one random single cycle through everyone.
   1 person looks after themself, 2 look after each other, 3+ form a loop.
   Avoids last week's caretaker -> ward pairs first, then pairs from any earlier week,
   so nobody draws the same ward again while there are people they have not had. */
export type Pair = { caretaker: string; ward: string };

export function cyclePairs(order: string[]): Pair[] {
  return order.map((id, k) => ({ caretaker: id, ward: order[(k + 1) % order.length] }));
}

function shuffle<T>(a: T[], rng: () => number): T[] {
  const out = a.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function makeRing(ids: string[], lastWeek: Pair[] = [], rng: () => number = Math.random, tries = 400, earlier: Pair[] = []): Pair[] {
  const people = [...new Set(ids)];
  if (people.length === 0) return [];
  if (people.length === 1) return [{ caretaker: people[0], ward: people[0] }];
  const old = new Set(lastWeek.map(p => `${p.caretaker}>${p.ward}`));
  // How many earlier weeks each pairing has already happened (last week included when listed).
  const seen = new Map<string, number>();
  for (const p of earlier) { const k = `${p.caretaker}>${p.ward}`; seen.set(k, (seen.get(k) ?? 0) + 1); }
  let best: Pair[] = [], bestOverlap = Infinity;
  for (let t = 0; t < tries; t++) {
    const pairs = cyclePairs(shuffle(people, rng));
    // A repeat of last week always costs more than any number of older repeats.
    const overlap = pairs.reduce((sum, p) => { const k = `${p.caretaker}>${p.ward}`; return sum + (old.has(k) ? 1000 : 0) + (seen.get(k) ?? 0); }, 0);
    if (overlap < bestOverlap) { best = pairs; bestOverlap = overlap; }
    if (overlap === 0) break;
  }
  return best;
}

/** True when pairs form exactly one cycle covering every id once as caretaker and once as ward. */
export function isSingleCycle(ids: string[], pairs: Pair[]): boolean {
  if (new Set(ids).size !== ids.length || pairs.length !== ids.length) return false;
  if (!ids.length) return true;
  const members = new Set(ids);
  if (pairs.some(p => !members.has(p.caretaker) || !members.has(p.ward))) return false;
  const next = new Map(pairs.map(p => [p.caretaker, p.ward]));
  if (next.size !== ids.length || new Set(pairs.map(p => p.ward)).size !== ids.length) return false;
  const visited = new Set<string>();
  let current = ids[0];
  while (!visited.has(current)) {
    visited.add(current);
    current = next.get(current)!;
  }
  return current === ids[0] && visited.size === ids.length;
}
