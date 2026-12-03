// Shared assertions for preview tools and the standalone browser runner.
const pause = () => new Promise(resolve => setTimeout(resolve, 80));
const check = (value, message) => { if (!value) throw new Error(message); };
const state = () => JSON.parse(sessionStorage.getItem('pn-sign-test-server'));
async function click(name, contains = false) {
  const button = [...document.querySelectorAll('button')].find(b => {
    const label = b.getAttribute('aria-label') || b.textContent.trim();
    return contains ? label.includes(name) : label === name;
  });
  check(button && !button.disabled, 'Missing or disabled button: ' + name);
  button.click(); await pause();
}
async function fill(value) {
  const input = document.querySelector('#sign-message');
  check(input && !input.disabled, 'Editor unavailable');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true })); await pause();
}
export async function phase(n) {
  if (n === 1) {
    await click('Open shop');
    check(!document.querySelector('textarea'), 'Shop must not contain editor');
    await click('Buy one marker for 3 BUX');
    check(document.body.textContent.includes('Retry marker purchase'), 'Expected uncertain purchase');
    check(state().bux === 9 && state().signs === 1 && state().board === null, 'Purchase semantics');
  } else if (n === 2) {
    await click('Open shop'); await click('Retry marker purchase');
    check(state().bux === 9 && state().signs === 1, 'Retry duplicated debit');
    await click('Later'); await click('Close');
  } else if (n === 3) {
    await click('Open inventory'); await click('Markers', true);
    const before = sessionStorage.getItem('pn-sign-test-server');
    await fill('Cancelled draft'); await click('Cancel');
    check(sessionStorage.getItem('pn-sign-test-server') === before, 'Cancellation mutated server');
    await click('Open inventory'); await click('Markers', true);
    check(document.querySelector('#sign-message').value === '', 'Cancelled draft should be discarded');
    await fill('W'.repeat(61));
    check([...document.querySelectorAll('button')].find(b => b.textContent === 'Use 1 marker').disabled, 'Long message accepted');
    await fill('A NEW MESSAGE'); await click('Use 1 marker');
    check(state().signs === 0 && state().bux === 9 && state().board === 'A NEW MESSAGE', 'Use should consume one sign without fee');
    check(document.querySelector('#sign-message').disabled, 'Uncertain payload must be locked');
    // Another resident writes later. The stale retry must not restore our old message.
    const server = state(); server.board = 'A LATER MESSAGE';
    sessionStorage.setItem('pn-sign-test-server', JSON.stringify(server));
  } else if (n === 4) {
    await click('Open inventory'); await click('Markers', true);
    check(document.querySelector('#sign-message').value === 'A NEW MESSAGE', 'Pending payload lost on reload');
    await click('Retry marker use');
    check(state().signs === 0 && state().bux === 9 && state().board === 'A LATER MESSAGE', 'Stale retry changed newer message');
    await click('Open shop'); await click('Buy one marker for 3 BUX'); await click('Use now');
    await fill('SECOND SIGN'); await click('Use 1 marker');
    check(state().bux === 6 && state().signs === 0 && state().board === 'SECOND SIGN', 'Use-now path failed');
    await click('Open inventory');
    check([...document.querySelectorAll('button')].find(b => b.textContent.includes('Markers')).disabled, 'Empty inventory enabled');
    await click('Close inventory'); await click('Open shop');
  }
  const sheet = document.querySelector('.sheet');
  if (sheet) check(sheet.scrollWidth <= sheet.clientWidth, 'Horizontal overflow');
  return 'PASS sign flow phase ' + n;
}
