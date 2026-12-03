const pause = (ms=120) => new Promise(r=>setTimeout(r,ms));
const assert = (v,m) => {if(!v) throw Error(m)};
const state=()=>JSON.parse(sessionStorage.getItem('pn-care-test-server'));
async function click(name) {const b=[...document.querySelectorAll('button')].find(b=>(b.getAttribute('aria-label')||b.textContent.trim()).startsWith(name));assert(b&&!b.disabled,'Missing '+name);b.click();await pause()}
export async function phase(n) {
 if(n===1){
  await click('Open shop');await click('Close');assert(!document.querySelector('.hud-cue-shop'),'Shop cue clears when opened');
  await click('Check off a task');
  await click('Walk the dog, check off task');
  assert(state().bux===13,'Check earns1');assert(state().ward.clean===2&&state().ward.fed===2,'Check never cares');
  assert(!document.querySelector('[aria-label="Feed or clean?"]'),'No choice');
  assert(document.querySelector('.hud-cue-shop'),'Shop shines after earning BUX');
  await click('Close');await click('Open shop');await click('Buy one food for 1 BUX');
  assert(state().food===1&&state().bux===12,'Buy debits1');assert(document.body.textContent.includes('Connection lost'),'Uncertain purchase shown');
 } else if(n===2){
  await click('Open shop');await click('Buy one food for 1 BUX');assert(state().food===1&&state().bux===12,'Reload retry no duplicate');
  assert(document.querySelector('.hud-cue-badge'),'Sack badge appears after purchase');
  await click('Close');await click('Open inventory');assert(!document.querySelector('.hud-cue-badge'),'Sack badge clears when opened');
  await click('Use Food');assert(state().food===0&&state().ward.fed===3,'One tap uses food');assert(document.body.textContent.includes('Retry use'),'Uncertain use visible');
 } else if(n===3){
  await click('Open inventory');await click('Use Food');assert(state().food===0&&state().ward.fed===3,'Use retry durable');
  await click('Open shop');await click('Buy one soap for 1 BUX');await click('Close');await click('Open inventory');await click('Use Soap');assert(state().soap===0&&state().ward.clean===3,'One tap uses soap');
  await click('Open shop');await click('Buy one food for 1 BUX');await click('Close');await click('Open inventory');await click('Use Food');
  assert([...document.querySelectorAll('button')].find(b=>b.textContent==='Use 1 Food').disabled,'Full disabled');await click('Cancel');assert(state().food===1,'Full retains');await click('Open shop');
 }
 return {phase:n,passed:true,state:state()};
}
