export interface PendingUndo { id: string; version: string }
const memory = new Map<string, PendingUndo>();
export const undoStorageKey = (owner: string, day: string, habit: string) => JSON.stringify(["pn-undo", owner, day, habit]);
export function readPendingUndo(key: string): PendingUndo | null {
  const cached = memory.get(key);
  if (cached) return cached;
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || "null");
    if (value && typeof value.id === "string" && typeof value.version === "string") {
      memory.set(key, value); return value;
    }
  } catch { /* Blocked storage does not block undo; memory covers retries this session. */ }
  return null;
}
export function savePendingUndo(key: string, request: PendingUndo) {
  memory.set(key, request);
  try { sessionStorage.setItem(key, JSON.stringify(request)); } catch { /* memory fallback */ }
}
export function clearPendingUndo(key: string) {
  memory.delete(key);
  try { sessionStorage.removeItem(key); } catch { /* memory fallback */ }
}
