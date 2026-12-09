import { test, expect } from "vitest";
import { textGrid } from "../src/pixel/font";
const pic = (s: string) => textGrid(s, "#").cells.map(r => r.map(c => c ? "#" : ".").join("")).join("/");
test("every dash draws as a dash", () => {
  const dash = pic("-");
  expect(dash).toBe(".../.../.../###/.../.../...");
  for (const ch of ["‐", "‑", "‒", "–", "—", "―", "−", "﹘", "﹣", "－"]) expect(pic(ch), ch.codePointAt(0)!.toString(16)).toBe(dash);
  expect(pic("-")).not.toBe(pic("?"));
});
