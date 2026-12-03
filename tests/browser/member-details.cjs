// Start: npx vite --config tests/browser/member-details.config.mts
// Run with Playwright on NODE_PATH. All API data is local and manually resolved.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.route("**/*", route => route.request().url().startsWith("http://127.0.0.1:5206/") ? route.continue() : route.abort());
    const respond = (memberId, day, fail = false, done = true) => page.evaluate(args =>
      window.memberDetailsFixture.respond(...args), [memberId, day, fail, done]);
    const pending = (memberId, day) => page.waitForFunction(({ memberId, day }) =>
      window.memberDetailsFixture.pendingRequests().some(r => r.memberId === memberId && r.day === day), { memberId, day });
    const details = page.locator(".member-day-details");
    const dayButton = name => page.getByRole("button", { name: new RegExp(`^${name}`) });
    for (const [width, height, phase] of [[390, 844, "day"], [320, 640, "night"]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`http://127.0.0.1:5206/tests/browser/member-details.html?phase=${phase}`);
      await page.getByRole("dialog", { name: "Bob's building" }).waitFor();
      assert.equal(await page.locator(".member-bux").count(), 0);
      assert.equal(await dayButton("Thursday").isDisabled(), true);
      const sizes = await page.locator(".habit-day").evaluateAll(nodes => nodes.map(node => ({ w: node.getBoundingClientRect().width, h: node.getBoundingClientRect().height })));
      assert.ok(sizes.every(s => s.w >= 44 && s.h >= 44), JSON.stringify(sizes));
      await dayButton("Wednesday").tap();
      await pending("Bob", "2026-11-25");
      await respond("Bob", "2026-11-25");
      await details.getByText("Walk the dog", { exact: true }).waitFor();
      assert.equal(await details.locator("li").count(), 3);
      assert.equal(await details.getByText("Not done", { exact: true }).count(), 2);
      assert.equal(await details.getByRole("checkbox").count(), 0);
      assert.equal(await details.getByText("1/3 done").count(), 1);
      await details.scrollIntoViewIfNeeded();
      assert.equal(await page.locator(".member-scroll").evaluate(el => el.scrollWidth <= el.clientWidth), true);
      if (await page.locator(".member-scroll").evaluate(el => el.scrollTop > 0)) {
        await page.getByRole("button", { name: "React with Bob", includeHidden: true }).waitFor({ state: "hidden" });
      }
      await page.screenshot({ path: path.join(__dirname, `../../screenshots/member-day-${width}-${phase}.png`) });
      await details.getByRole("button", { name: "Close day" }).tap();
      assert.equal(await details.count(), 0);

      // Out-of-order replies must not replace the newly selected day.
      await dayButton("Wednesday").tap(); await pending("Bob", "2026-11-25");
      await dayButton("Monday").tap(); await pending("Bob", "2026-11-23");
      await respond("Bob", "2026-11-23");
      await details.getByText("Monday's old habit").waitFor();
      await respond("Bob", "2026-11-25");
      assert.equal(await details.getByText("Walk the dog", { exact: true }).count(), 0);
      assert.equal(await details.getByText("Monday's old habit").count(), 1);

      // Resident swipe clears pending details; even its late reply stays hidden.
      await dayButton("Tuesday").tap(); await pending("Bob", "2026-11-24");
      const heading = page.locator(".member-hd");
      await heading.scrollIntoViewIfNeeded();
      const rect = await heading.boundingBox();
      await page.mouse.move(rect.x + rect.width / 2, rect.y + 15);
      await page.mouse.down(); await page.mouse.move(rect.x + rect.width / 2 - 65, rect.y + 15, { steps: 5 }); await page.mouse.up();
      await page.getByRole("dialog", { name: "Ana's building" }).waitFor();
      await respond("Bob", "2026-11-24");
      assert.equal(await details.count(), 0);
      assert.equal(await page.locator(".member-bux").innerText(), "-1 BUX");
      await dayButton("Wednesday").tap(); await pending("Ana", "2026-11-25");
      await respond("Ana", "2026-11-25", true);
      await details.getByRole("alert").waitFor();
      await details.getByRole("button", { name: "Try again" }).tap();
      await pending("Ana", "2026-11-25"); await respond("Ana", "2026-11-25", false, false);
      await details.getByText("Walk the dog", { exact: true }).waitFor();
      assert.equal(await details.getByText("0/3 done").count(), 1);
      assert.match(await dayButton("Wednesday").getAttribute("aria-label"), /0 of 3/);
    }
    assert.deepEqual(errors, []);
    console.log("PASS: 390/320 phone layout, own-only balance, tappable/read-only details, stale replies, resident swipe, failure/retry");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
