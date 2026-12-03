// Start the isolated Vite config, then run with Playwright on NODE_PATH.
// All backend and auth traffic is mocked locally. No production network access.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const A = '00000000-0000-4000-8000-000000000001';
const B = '00000000-0000-4000-8000-000000000002';
const session = id => ({ access_token: `${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: id, exp: 9999999999 })).toString('base64url')}.test`, refresh_token: 'test-only', token_type: 'bearer', expires_at: 9999999999,
  user: { id, email: `${id}@example.invalid`, aud: 'authenticated', role: 'authenticated' } });

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let actor = A, day = '2026-11-26', mode = 'signup', balance = 0, claims = 0, lost = false, fail = false;
    let pending;
    const receipts = new Map(), days = new Set();
    const member = id => ({ id, name: id === A ? 'Mira' : 'Jules', pronouns: null, look: mode === 'signup' ? null : {}, slot: 0,
      leaving: false, ready: true, in_ring: mode === 'solo', ward_id: id, caretaker_id: id, clean: 2, fed: 2,
      tomatoed: false, dollars: balance, habit_names: ['Walk'], days: [{ day, done: 0, total: 1 }] });
    const town = () => ({ today: day, week_start: '2026-11-23', me: { ...member(actor), tomatoes: 0, group_id: mode === 'signup' ? null : 'town', reveal_seen_week: '2026-11-23' },
      group: mode === 'signup' ? null : { id: 'town', name: 'Everybody', creator_id: actor, current_week: mode === 'solo' ? '2026-11-23' : null, needs_rollover: false },
      members: mode === 'signup' ? [] : [member(actor)], last_ring: [] });
    const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.origin !== 'http://127.0.0.1:5206') return route.abort();
      if (url.pathname === '/rest/v1/rpc/pn_town') return json(route, town());
      if (url.pathname === '/rest/v1/habits') return json(route, mode === 'signup' ? [] : [{ id: 'h', name: 'Walk', starts_on: '2026-11-01', ends_on: null, position: 0 }]);
      if (url.pathname === '/rest/v1/habit_logs') return json(route, []);
      if (url.pathname === '/auth/v1/user') return json(route, session(actor).user);
      if (url.pathname === '/rest/v1/rpc/daily_check_in') {
        claims++;
        const args = req.postDataJSON();
        if (fail) return json(route, { code: 'XX000', message: 'Fixture unavailable' }, 503);
        const key = `${args.expected_user}:${args.request_id}`, dayKey = `${args.expected_user}:${args.expected_day}`;
        let result = receipts.get(key);
        if (!result) {
          const awarded = !days.has(dayKey) && args.expected_day === day;
          result = { user_id: args.expected_user, day: args.expected_day, awarded,
            status: awarded ? 'awarded' : args.expected_day === day ? 'already_claimed' : 'stale' };
          if (awarded) { days.add(dayKey); balance++; result.dollars = balance; receipts.set(key, result); }
        }
        if (pending) { const gate = pending; pending = undefined; await gate; }
        if (lost) { lost = false; return route.abort(); }
        return json(route, result);
      }
      if (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/')) throw new Error(`Unhandled mock: ${url.pathname}`);
      return route.continue();
    });
    await page.addInitScript(s => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('pn-auth', JSON.stringify(s)); sessionStorage.setItem('seeded', 'yes'); } }, session(A));
    const foreground = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const notice = page.getByRole('status').filter({ hasText: 'Daily check-in' });
    await page.goto('http://127.0.0.1:5206/');
    await page.getByRole('img', { name: 'Daily habits' }).waitFor();
    assert.equal(balance, 1); assert.equal(claims, 1);
    assert.equal(await notice.count(), 0);
    mode = 'waiting'; await foreground();
    await page.getByRole('button', { name: 'Start the week' }).waitFor();
    assert.equal(await notice.count(), 0); assert.equal(claims, 1);
    await page.reload(); await page.getByRole('button', { name: 'Start the week' }).waitFor();
    assert.equal(await notice.count(), 0);
    mode = 'solo'; await foreground();
    await page.getByRole('button', { name: 'Open balance, 1 BUX' }).waitFor();
    await notice.waitFor();
    await page.getByRole('button', { name: 'Dismiss daily check-in' }).click();
    await page.reload(); await page.getByRole('button', { name: 'Open balance, 1 BUX' }).waitFor();
    assert.equal(claims, 1); assert.equal(await notice.count(), 0);
    day = '2026-11-27'; await foreground();
    await notice.waitFor(); await page.getByRole('button', { name: 'Open balance, 2 BUX' }).waitFor();
    assert.equal(claims, 2);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 640 });
      const box = await page.locator('.daily-check-in').boundingBox();
      assert(box.x >= 0 && box.x + box.width <= width);
      await page.screenshot({ path: path.join(__dirname, `../../screenshots/daily-check-in-${width}.png`) });
    }
    await notice.waitFor({ state: 'hidden', timeout: 10000 });
    // Lost response recovers the same receipt across reload, then stays quiet.
    day = '2026-11-28'; lost = true; await foreground();
    await page.waitForFunction(() => !!JSON.parse(localStorage.getItem('pn.daily-check-in.00000000-0000-4000-8000-000000000001')).pending);
    await page.waitForTimeout(150);
    await page.reload(); await notice.waitFor();
    assert.equal(balance, 3); assert.equal(claims, 4);
    await page.getByRole('button', { name: 'Dismiss daily check-in' }).click();
    // Account changes hide in-flight notices and a receipt cannot cross accounts.
    day = '2026-11-29'; let release; pending = new Promise(r => { release = r; });
    await foreground(); await page.waitForTimeout(150);
    actor = B;
    await page.evaluate(async s => { const { supabase } = await import('/src/lib/supabase.ts'); await supabase.auth.setSession(s); }, session(B));
    release();
    await notice.waitFor();
    assert.equal(await page.locator('.daily-check-in').count(), 1);
    // An unavailable reward endpoint must still let a player into the app.
    await page.getByRole('button', { name: 'Dismiss daily check-in' }).click();
    day = '2026-11-30'; fail = true;
    await page.reload(); await page.getByRole('button', { name: /^Open balance,/ }).waitFor();
    assert.equal(await notice.count(), 0);
    assert.deepEqual(errors, []);
    // An unauthenticated install link never requests a check-in.
    const count = claims;
    await page.evaluate(() => { localStorage.removeItem('pn-auth'); });
    await page.goto('http://127.0.0.1:5206/?install=1');
    await page.getByRole('button', { name: /sign in/i }).first().waitFor();
    assert.equal(claims, count);
    console.log('PASS: real App first entry, waiting/solo, reload, foreground new day, own balance, dismissal/timeout, 390/320px, lost response retry, account switch, failure isolation, unauthenticated install');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
