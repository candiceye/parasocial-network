import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import handler from "../api/avatar";

function request(asset: string, look = "old-personalized-look") {
  const result = { code: 200, headers: {} as Record<string, string> };
  handler({ url: `/api/avatar?asset=${asset}&look=${look}` } as VercelRequest, {
    setHeader(key: string, value: string) { result.headers[key] = value; },
    status(code: number) { result.code = code; return this; }, end() {},
  } as unknown as VercelResponse);
  return result;
}
describe("shared character app icon", () => {
  it("redirects old personalized URLs to shared assets regardless of saved look", () => {
    for (const asset of ["180", "192", "512", "maskable", "manifest", "install"]) {
      const result = request(asset);
      expect(result.code).toBe(307);
      expect(result).toEqual(request(asset, "different-look"));
      expect(result.headers.Location).not.toContain("look=");
      expect(result.headers["Cache-Control"]).toBe("no-store");
    }
    expect(request("install").headers.Location).toBe("/?install=1");
    expect(request("invalid").code).toBe(404);
  });
  it("serves correctly sized shared PNGs referenced by the manifest", () => {
    const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    for (const icon of manifest.icons) {
      const png = readFileSync(`public${icon.src.split("?")[0]}`);
      expect(png.readUInt32BE(16)).toBe(parseInt(icon.sizes));
      expect(png.readUInt32BE(20)).toBe(parseInt(icon.sizes));
      expect(icon.src).toContain("v=beanie3");
    }
  });
});
