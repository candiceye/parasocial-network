const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
 const browser = await chromium.launch({channel:'chrome',headless:true});
 try {
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const base = process.env.SIGN_TEST_URL || 'http://127.0.0.1:5206';
  await page.route('**/*',r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
  await page.goto(base + '/tests/browser/billboard.html?fail=1');
  for (const n of [1,2,3,4]) {
   await page.getByRole('button',{name:'Open shop'}).waitFor();
   console.log(await page.evaluate(async n => (await import('./sign-flow.js')).phase(n),n));
   if(n < 4) await page.reload();
  }
  for(const width of [320,390]) {
   await page.setViewportSize({width,height:width===320?640:844});
   assert.equal(await page.locator('.sheet').evaluate(e=>e.scrollWidth<=e.clientWidth),true);
   await page.screenshot({path:`screenshots/sign-inventory-shop-${width}.png`});
  }
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
