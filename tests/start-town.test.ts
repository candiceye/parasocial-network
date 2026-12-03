import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ userFrom: vi.fn(), db: vi.fn(), startWeek: vi.fn() }));
vi.mock("../api/_lib/server.js", () => ({ ...mocks, onlyPost: () => true,
  fail: (res: any, code: number, error: string) => res.status(code).json({ error }) }));
import handler from "../api/start";
beforeEach(() => vi.resetAllMocks());
it("rejects a non-host before starting the town", async () => {
  mocks.userFrom.mockResolvedValue({ id: "player-two" });
  mocks.db.mockReturnValue({ from: () => ({ select: () => ({ eq: () => ({
    maybeSingle: async () => ({ data: { group_id: "town" } }),
    single: async () => ({ data: { id: "town", creator_id: "host", current_week: null } }),
  }) }) }) });
  const res: any = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  await handler({ method: "POST" } as any, res);
  expect(res.status).toHaveBeenCalledWith(403);
  expect(mocks.startWeek).not.toHaveBeenCalled();
});
