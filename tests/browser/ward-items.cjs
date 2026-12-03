const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || '/Users/candiceye/.npm/_npx/705bc6b22212b352/node_modules/playwright');
(async () => {
 const browser = await chromium.launch({ channel:'chrome', headless:true });
 const page = await browser.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2, reducedMotion:'reduce' });
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 const url=(q='')=>(process.env.TEST_BASE_URL||'http://localhost:5206')+'/tests/browser/ward-items.html'+q;
 const state=()=>page.evaluate(()=>({...window.wardItemsFixture, receipts:[...window.wardItemsFixture.receipts], splatted:[...window.wardItemsFixture.splatted]}));
 const openWard=()=>page.getByRole('button',{name:"Open Bob's character card",exact:true}).click();
 const food=()=>page.getByRole('button',{name:/^Use Food, /});
 const soap=()=>page.getByRole('button',{name:/^Use Soap, /});
 await page.goto(url()); await openWard();
 assert.equal(await page.locator('.member-care-shortcut').count(),2);
 assert.equal(await page.getByRole('button',{name:'Throw a tomato at Bob',exact:true}).count(),0);
 await page.screenshot({path:'screenshots/ward-item-shortcuts.png'});
 await food().click();
 assert.ok(await page.getByText('You have 2 Food in your sack.',{exact:true}).isVisible());
 assert.equal((await state()).careCalls.length,0,'first tap never consumes');
 assert.ok(await page.locator('.member-sheet').evaluate(e=>e.inert),'background card inert');
 assert.equal(await page.locator('.member-sheet').evaluate(e=>getComputedStyle(e).display),'flex','background card stays visible');
 await page.screenshot({path:'screenshots/ward-item-confirm.png'});
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.ok(await food().isVisible()); assert.equal((await state()).food,2);
 await food().click(); await page.getByRole('button',{name:'Use',exact:true}).click();
 await page.waitForFunction(()=>window.wardItemsFixture.food===1);
 await page.waitForFunction(()=>!document.querySelector('.ward-care-layer'),null,{timeout:5000});
 assert.ok(await food().isVisible()); assert.equal((await state()).fed,2);
 await soap().click(); await page.getByRole('button',{name:'Use',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.ward-care-layer'));
 assert.equal((await state()).soap,1); assert.equal((await state()).clean,2);
 assert.equal((await state()).careCalls.length,2,'one item per confirmation');
 // Browse to another resident, use their tomato shortcut, then return to the same resident.
 await page.getByRole('button',{name:'Next person',exact:true}).click();
 await page.getByRole('button',{name:'Throw a tomato at Cy',exact:true}).click();
 assert.equal((await state()).tomatoCalls.length,0);
 assert.ok(await page.getByText('Tomatoes in your sack',{exact:true}).isVisible());
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.ok(await page.getByRole('dialog',{name:"Cy's building",exact:true}).isVisible());
 await page.getByRole('button',{name:'Throw a tomato at Cy',exact:true}).click();
 await page.getByRole('button',{name:'Throw a tomato',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.ward-care-layer'));
 assert.equal((await state()).tomatoes,1);
 assert.ok(await page.getByRole('dialog',{name:"Cy's building",exact:true}).isVisible());
 await page.getByRole('button',{name:'Throw a tomato at Cy',exact:true}).click();
 assert.ok(await page.getByText('Cy is already tomatoed!',{exact:true}).isVisible());
 await page.getByRole('button',{name:'Got it',exact:true}).click();
 // Viewer is another caretaker's ward. Self-target is allowed by the existing API rules.
 await page.getByRole('button',{name:'Next person',exact:true}).click();
 const hanger=await page.getByRole('button',{name:'Edit avatar',exact:true}).boundingBox();
 const close=await page.getByRole('button',{name:'Close',exact:true}).boundingBox();
 const tomato=page.getByRole('button',{name:'Throw a tomato at Ana',exact:true});
 const tomatoBox=await tomato.boundingBox();
 assert.equal(hanger.x,tomatoBox.x,'hanger and tomato align in the left stack');
 assert.ok(hanger.y+hanger.height<tomatoBox.y && hanger.x<close.x,'tomato sits below the hanger');
 await tomato.click(); await page.getByRole('button',{name:'Throw a tomato',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.ward-care-layer'));
 assert.equal((await state()).tomatoCalls.at(-1).target_id,'Ana');
 await page.goto(url('?empty&splatted')); await openWard();
 assert.ok(await food().isDisabled()); assert.ok(await soap().isDisabled());
 await page.getByRole('button',{name:'Next person',exact:true}).click();
 await page.getByRole('button',{name:'Throw a tomato at Cy',exact:true}).click();
 assert.ok(await page.getByText('Cy is already tomatoed!',{exact:true}).isVisible(),'splatted has priority over empty');
 assert.equal((await state()).tomatoCalls.length,0);
 await page.goto(url('?empty')); await openWard(); await page.getByRole('button',{name:'Next person',exact:true}).click();
 const emptyTomato=page.getByRole('button',{name:'Throw a tomato at Cy',exact:true});
 assert.equal(await emptyTomato.getAttribute('data-dim'),'true'); assert.equal(await emptyTomato.isDisabled(),false);
 await emptyTomato.click(); assert.ok(await page.getByText('You have no tomatoes! Buy one from the shop.',{exact:true}).isVisible());
 assert.equal((await state()).tomatoCalls.length,0);
 await page.screenshot({path:'screenshots/ward-tomato-empty.png'});
 for(const scenario of ['full','dirty','bus']) {
   await page.goto(url('?'+scenario)); await openWard();
   if(scenario==='full') { await food().click(); assert.ok(await page.getByRole('button',{name:'Use',exact:true}).isDisabled()); }
   else { await page.getByRole('button',{name:'Next person',exact:true}).click();
     if(scenario==='bus') assert.equal(await page.getByRole('button',{name:'Throw a tomato at Cy',exact:true}).count(),0,'no shortcut for waiting residents');
     else { await page.getByRole('button',{name:'Throw a tomato at Cy',exact:true}).click(); assert.equal(await page.getByRole('button',{name:'Throw a tomato',exact:true}).count(),0); }
   }
   assert.equal((await state()).careCalls.length,0); assert.equal((await state()).tomatoCalls.length,0);
 }
 await page.goto(url('?solo')); await page.getByRole('button',{name:'Open your character card',exact:true}).click();
 assert.ok(await food().isVisible()); assert.ok(await soap().isVisible());
 assert.equal(await page.getByRole('button',{name:'Throw a tomato at Ana',exact:true}).count(),0);
 await page.screenshot({path:'screenshots/ward-items-solo.png'});
 await soap().click(); await page.getByRole('button',{name:'Use',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.ward-care-layer'));
 assert.equal((await state()).careCalls.at(-1).target_id,'Ana');
 // A network loss after use keeps the original idempotency key on retry.
 await page.goto(url('?fail')); await openWard(); await soap().click(); await page.getByRole('button',{name:'Use',exact:true}).click();
 await page.getByRole('button',{name:'Retry use',exact:true}).waitFor();
 await page.getByRole('button',{name:'Retry use',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.ward-care-layer'));
 const retry=await state(); assert.equal(retry.soap,1); assert.equal(retry.clean,2); assert.equal(retry.careCalls.length,2);
 assert.equal(retry.careCalls[0].request_id,retry.careCalls[1].request_id);
 assert.deepEqual(errors,[]);
 console.log('PASS: ward-only care, confirmations/counts, cancel/return, food/soap refresh, own and other resident tomatoes, empty/splatted/full/bus guards, solo hanger, idempotent retry.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
