import { describe, expect, it } from "vitest";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import handler from "../api/avatar";
import { avatarAsset, avatarKey, lookFromKey } from "../shared/avatar-icon";
import { DEFAULT_LOOK, type Look } from "../src/pixel/character";

async function request(url: string) {
  const result = { code: 200, body: undefined as string | Buffer | undefined };
  await handler({ url } as VercelRequest, {
    setHeader() {},
    status(code: number) { result.code = code; return this; },
    end(body?: string | Buffer) { result.body = body; },
  } as unknown as VercelResponse);
  return result;
}

describe("avatar installation", () => {
  const look: Look = { ...DEFAULT_LOOK, hair: "Spiky", hat: "Cap" };
  const key = avatarKey(look);

  it("serves personalized launch metadata in the first HTML response", async () => {
    expect(lookFromKey(key)).toEqual(look);
    const html = (await request(avatarAsset(key, "install"))).body;
    expect(html).toContain(avatarAsset(key, "180").replace("&", "&amp;"));
    expect(html).toContain(avatarAsset(key, "manifest").replace("&", "&amp;"));
    const manifest = JSON.parse(String((await request(avatarAsset(key, "manifest"))).body));
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    for (const icon of manifest.icons) {
      expect(icon.src).toContain(key);
      const png = (await request(icon.src)).body as Buffer;
      expect(png.readUInt32BE(16)).toBe(parseInt(icon.sizes));
      expect(png.readUInt32BE(20)).toBe(parseInt(icon.sizes));
    }
  });

  it("renders different faces for different saved looks", async () => {
    const first = (await request(avatarAsset(key, "180"))).body as Buffer;
    const other = (await request(avatarAsset(avatarKey(DEFAULT_LOOK), "180"))).body as Buffer;
    expect(first.readUInt32BE(16)).toBe(180);
    expect(first.equals(other)).toBe(false);
    expect((await request(avatarAsset("invalid", "180"))).code).toBe(400);
  });
});
