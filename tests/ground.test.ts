import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { groundColor } from "../src/pixel/phase";

describe("ground color", () => {
  it("index.html's first-paint table matches the app's", () => {
    const html = readFileSync("index.html", "utf8");
    const table = html.match(/var ground = (\{[^}]*\})/)?.[1];
    expect(table).toBeTruthy();
    const copy = JSON.parse(table!.replace(/(\w+):/g, '"$1":'));
    for (const phase of ["sunrise", "day", "afternoon", "night"] as const) expect(copy[phase]).toBe(groundColor(phase));
  });
});
