import { afterEach, describe, expect, it, vi } from "vitest";
import { clearPendingUndo, readPendingUndo, savePendingUndo, undoStorageKey } from "../src/lib/undo-request";

afterEach(() => vi.unstubAllGlobals());
describe("undo retry identity", () => {
  it("separates accounts, tasks and game days", () => {
    expect(new Set([undoStorageKey("a", "today", "h"), undoStorageKey("b", "today", "h"), undoStorageKey("a", "yesterday", "h"), undoStorageKey("a", "today", "other")]).size).toBe(4);
  });
  it("recovers the original operation and check version from storage", () => {
    const request = { id: "original", version: "original-check-time" };
    vi.stubGlobal("sessionStorage", { getItem: () => JSON.stringify(request), removeItem: vi.fn() });
    const key = undoStorageKey("persisted", "today", "h");
    expect(readPendingUndo(key)).toEqual(request);
    clearPendingUndo(key);
  });
  it("retains retry identity even if browser storage is blocked", () => {
    vi.stubGlobal("sessionStorage", { getItem() { throw Error(); }, setItem() { throw Error(); }, removeItem() { throw Error(); } });
    const key = undoStorageKey("blocked", "today", "h");
    const request = { id: "same-request", version: "same-check" };
    savePendingUndo(key, request);
    expect(readPendingUndo(key)).toEqual(request);
    clearPendingUndo(key);
    expect(readPendingUndo(key)).toBeNull();
  });
});
