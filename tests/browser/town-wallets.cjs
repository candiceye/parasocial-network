const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || '/Users/candiceye/.npm/_npx/705bc6b22212b352/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 const url=(q)=>(process.env.TEST_BASE_URL||'http://localhost:5206')+'/tests/browser/ward-items.html'+q;
 // Legacy schema still receives legacy RPC shapes during deployment.
 await page.goto(url(''));
 await page.getByRole('button',{name:"Open Bob's character card",exact:true}).click();
 await page.getByRole('button',{name:/^Use Soap, /}).click();
 await page.getByRole('button',{name:'Use',exact:true}).click();
 await page.waitForFunction(()=>window.wardItemsFixture.careCalls.length===1);
 assert.equal(await page.evaluate(()=>window.wardItemsFixture.careCalls[0].expected_town),undefined);
 // A lost response in the migrated economy retains its town and request ID.
 await page.goto(url('?wallets&fail'));
 await page.getByRole('button',{name:"Open Bob's character card",exact:true}).click();
 await page.getByRole('button',{name:/^Use Soap, /}).click();
 await page.getByRole('button',{name:'Use',exact:true}).click();
 await page.getByRole('button',{name:'Retry use',exact:true}).waitFor();
 const pending=await page.evaluate(()=>({calls:window.wardItemsFixture.careCalls,keys:Object.keys(localStorage).filter(k=>k.includes('pn-care'))}));
 assert.equal(pending.calls[0].expected_town,'town');
 assert.ok(pending.keys.some(k=>JSON.parse(k).at(-1)==='town'));
 await page.getByRole('button',{name:'Retry use',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.ward-care-layer'));
 const calls=await page.evaluate(()=>window.wardItemsFixture.careCalls);
 assert.equal(calls.length,2); assert.equal(calls[0].request_id,calls[1].request_id);
 assert.equal(calls[1].expected_town,'town');
 await page.getByRole('button',{name:'Next person',exact:true}).click();
 await page.getByRole('button',{name:'Throw a tomato at Cy',exact:true}).click();
 await page.getByRole('button',{name:'Throw a tomato',exact:true}).click();
 await page.waitForFunction(()=>window.wardItemsFixture.tomatoCalls.length===1);
 assert.equal(await page.evaluate(()=>window.wardItemsFixture.tomatoCalls[0].expected_town),'town');
 assert.deepEqual(errors,[]);
 console.log('PASS: backward-compatible client requests and town-bound care retry/tomato throw');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
