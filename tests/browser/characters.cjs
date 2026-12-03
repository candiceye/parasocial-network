// Start Vite, then run with Playwright available on NODE_PATH.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 750 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const base = process.env.TEST_ORIGIN || "http://127.0.0.1:5199";
    await page.route("**/*", route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    const fixture = base + "/tests/browser/characters.html";
    const dialog = page.getByRole("dialog");
    const parts = page.locator(".character-reaction");
    const wait = ms => page.waitForTimeout(ms);
    const shot = name => page.screenshot({ path: path.join(__dirname, "../../screenshots", name + ".png") });
    const point = (id, home = false) => page.evaluate(async ([id, home]) =>
      (await import("/tests/browser/characters.tsx")).point(id, home), [id, home]);
    async function swipe(dx, dy = 0) {
      const rect = await dialog.boundingBox();
      const x = rect.x + rect.width / 2, y = rect.y + 36;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y + dy, { steps: 8 });
      await page.mouse.up();
    }
    const cdp = await page.context().newCDPSession(page);
    async function touchSwipe(x, y, dx, dy) {
      const send = (type, points) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
      await send("touchStart", [{ x, y }]);
      await wait(30);
      for (let step = 1; step <= 8; step++) {
        await send("touchMove", [{ x: x + dx * step / 8, y: y + dy * step / 8 }]);
        await wait(20);
      }
      await send("touchEnd", []);
    }
    async function atPerson(id, action) {
      const { x, y } = await point(id);
      await page.mouse.move(x, y);
      await action(x, y);
    }
    await page.goto(fixture);
    await page.locator(".label").first().waitFor();
    await atPerson("Mira", async () => {
      await page.mouse.down();
      await parts.nth(2).waitFor();
      assert.equal(await page.locator(".label").filter({ hasText: "Mira" }).locator(".st").innerText(), "SHINY");
      assert.ok(await parts.getByRole("img", { name: "Happy heart" }).count() >= 3);
      await shot("character-hold-hearts");
      await page.mouse.up();
    });
    assert.equal(await dialog.count(), 0);
    await wait(1450);
    assert.equal(await parts.count(), 0);

    await atPerson("Mira", async (x, y) => page.touchscreen.tap(x, y));
    await dialog.getByRole("button", { name: "React with Mira" }).click({ clickCount: 3 });
    assert.equal(await dialog.locator(".character-reaction").count(), 3);
    const avatar = await dialog.locator(".reaction-avatar").boundingBox();
    await touchSwipe(avatar.x + 70, avatar.y + 40, -64, 2);
    assert.equal(await dialog.locator(".character-reaction").count(), 0);
    await dialog.getByRole("button", { name: "React with Jules" }).click({ clickCount: 3 });
    assert.equal(await dialog.getByRole("img", { name: "Growl" }).count(), 3);
    await shot("character-sheet-growls");
    await swipe(85);
    assert.equal(await dialog.getAttribute("aria-label"), "Mira's building");
    await swipe(85);
    assert.equal(await dialog.getAttribute("aria-label"), "Rowan's building");
    await swipe(-85);
    assert.equal(await dialog.getAttribute("aria-label"), "Mira's building");
    await swipe(4, 70);
    assert.equal(await dialog.getAttribute("aria-label"), "Mira's building");
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    const home = await point("Mira", true);
    await page.touchscreen.tap(home.x, home.y);
    await dialog.waitFor();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await atPerson("Mira", async (x, y) => {
      const before = await page.locator(".world").boundingBox();
      await page.mouse.down();
      await page.mouse.move(x + 50, y + 20, { steps: 4 });
      await wait(520);
      await page.mouse.up();
      const after = await page.locator(".world").boundingBox();
      assert.ok(before.x !== after.x || before.y !== after.y);
      assert.equal(await parts.count(), 0);
      assert.equal(await dialog.count(), 0);
    });
    await atPerson("Mira", async () => {
      await page.mouse.down();
      await page.locator(".town").dispatchEvent("pointercancel", { pointerId: 1 });
      await wait(540);
      await page.mouse.up();
      assert.equal(await parts.count(), 0);
      assert.equal(await dialog.count(), 0);
    });
    await atPerson("Jules", async () => {
      for (let i = 0; i < 2; i++) {
        await page.mouse.down();
        await parts.getByRole("img", { name: "Growl" }).nth(i).waitFor();
        await page.mouse.up();
      }
      assert.equal(await dialog.count(), 0);
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(fixture + "?single");
    await page.locator(".label").waitFor();
    await atPerson("Mira", (x, y) => page.touchscreen.tap(x, y));
    await swipe(-80);
    await swipe(80);
    await dialog.getByRole("button", { name: "React with Mira" }).click();
    assert.equal(await parts.evaluate(e => getComputedStyle(e).animationName), "none");
    assert.equal(await page.evaluate(async () => (await import("/src/pixel/canvas.ts")).pixelCheck().ok), true);
    await page.setViewportSize({ width: 390, height: 300 });
    await page.goto(fixture + "?single");
    await page.locator(".label").waitFor();
    await page.getByRole("button", { name: /Your ward/ }).click();
    await page.waitForFunction(() => { const el = document.querySelector(".member-scroll"); return el.scrollHeight > el.clientHeight; });
    await dialog.locator(".member-scroll").evaluate(el => { el.scrollTop = 0; });
    const short = await dialog.boundingBox();
    await cdp.send("Input.synthesizeScrollGesture", {
      x: Math.round(short.x + short.width / 2), y: Math.round(short.y + short.height - 30),
      yDistance: -120, gestureSourceType: "touch",
    });
    await page.waitForFunction(() => document.querySelector(".member-scroll").scrollTop > 0);
    assert.deepEqual(errors, []);
    console.log("Character interaction checks passed");
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
