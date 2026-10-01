import { LumaBluetooth } from './ble.js';
const $ = (id) => document.getElementById(id);
const bluetooth = new LumaBluetooth();
let mode = 'disconnected';
let power = false;
let selectedMinutes = 0;
let deadline = 0;
let busy = false;
let toastTimeout;
const timerButtons = [...document.querySelectorAll('[data-minutes]')];

function toast(message, duration = 6500) {
  $('toast-text').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { $('toast').hidden = true; }, duration);
}
function remaining() { return deadline ? Math.max(0, Math.ceil((deadline - performance.now()) / 1000)) : 0; }
function render() {
  const active = mode === 'live' || mode === 'demo';
  const lit = active && power;
  document.body.classList.toggle('is-on', lit);
  document.body.classList.toggle('connected', mode === 'live');
  document.body.classList.toggle('demo-mode', mode === 'demo');
  document.body.classList.toggle('connecting', mode === 'connecting');
  document.body.classList.toggle('pending', busy);
  $('power-toggle').disabled = !active || busy;
  $('power-toggle').setAttribute('aria-checked', String(lit));
  $('power-toggle').setAttribute('aria-label', lit ? 'Turn light off' : 'Turn light on');
  $('power-toggle').setAttribute('aria-busy', String(busy));
  $('connection-button').disabled = mode === 'connecting' || busy;
  $('connection-label').textContent = mode === 'live' ? 'Disconnect light' : mode === 'connecting' ? 'Connecting…' : 'Connect your light';
  $('device-badge').textContent = mode === 'demo' ? 'DEMO PREVIEW' : 'BLUETOOTH';
  $('power-word').textContent = busy ? 'SENDING' : lit ? 'ON' : 'OFF';
  $('power-description').textContent = busy ? 'Waiting for your light to confirm…' : mode === 'demo' ? 'Preview mode. Your device is not controlled.' : mode === 'live' ? (power ? 'Your light is on. Enjoy the moment.' : 'Your light is off. A moment of calm.') : 'Connect to bring your light to life.';
  $('control-status').replaceChildren();
  const dot = document.createElement('span'); dot.className = 'status-dot';
  $('control-status').append(dot, document.createTextNode(busy ? 'Sending to your ESP32' : mode === 'live' ? 'Confirmed by your ESP32' : mode === 'demo' ? 'Demo · visual preview only' : 'Waiting for your light'));
  $('scene-title').textContent = lit ? 'Warmth, on demand.' : 'Quiet possibility.';
  $('scene-indicator').replaceChildren();
  const sceneDot = document.createElement('span'); sceneDot.className = 'status-dot';
  $('scene-indicator').append(sceneDot, document.createTextNode(mode === 'demo' ? (lit ? 'DEMO · ON' : 'DEMO · OFF') : lit ? 'LIGHT ON' : 'LIGHT OFF'));
  $('scene-mode').textContent = mode === 'demo' ? 'VISUAL PREVIEW' : 'BLUETOOTH CONTROL';
  $('detail-device').textContent = mode === 'live' ? (bluetooth.device?.name || 'Luma Light') + ' · Connected' : 'Your ESP32, reimagined.';
  $('demo-button').firstChild.textContent = mode === 'demo' ? 'Leave demo ' : 'Explore demo ';
  $('demo-caption').textContent = mode === 'demo' ? 'Just a preview. Connect for the real thing.' : 'A feel for the experience, before you connect.';
  $('demo-button').disabled = busy || mode === 'connecting';
  for (const button of timerButtons) {
    const selected = Number(button.dataset.minutes) === selectedMinutes;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
    button.disabled = busy || mode === 'connecting';
  }
  updateCountdown();
}
function updateCountdown() {
  const seconds = remaining();
  $('timer-note').textContent = power && deadline ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} LEFT` : 'AUTO-OFF';
}
function acceptState(state) {
  power = state.power;
  deadline = power && state.remainingSeconds ? performance.now() + state.remainingSeconds * 1000 : 0;
  if (power) selectedMinutes = state.minutes;
  render();
}
bluetooth.addEventListener('state', (event) => acceptState(event.detail));
bluetooth.addEventListener('connected', () => { mode = 'live'; render(); toast('Your light is connected. Make yourself at home.'); });
bluetooth.addEventListener('disconnected', () => {
  const wasLive = mode === 'live';
  if (mode !== 'demo') { mode = 'disconnected'; power = false; deadline = 0; busy = false; render(); }
  if (wasLive) toast('Bluetooth disconnected. Your light switches off when the connection is lost.');
});
bluetooth.addEventListener('error', (event) => toast(event.detail));
$('connection-button').addEventListener('click', async () => {
  if (mode === 'live') { bluetooth.disconnect(); return; }
  if (mode === 'connecting' || busy) return;
  mode = 'connecting'; power = false; deadline = 0; render();
  try { await bluetooth.connect(); }
  catch (error) { mode = 'disconnected'; render(); toast(error.message, 11000); }
});
async function setLight(nextPower, minutes = selectedMinutes) {
  if (busy) return;
  if (mode === 'demo') {
    power = nextPower;
    deadline = power && minutes ? performance.now() + minutes * 60000 : 0;
    render(); return;
  }
  if (mode !== 'live') return;
  busy = true; render();
  try { acceptState(await bluetooth.command(nextPower, minutes)); }
  catch (error) { toast(error.message, 9000); }
  finally { busy = false; render(); }
}
$('power-toggle').addEventListener('click', () => setLight(!power));
for (const button of timerButtons) button.addEventListener('click', async () => {
  const previous = selectedMinutes;
  selectedMinutes = Number(button.dataset.minutes);
  if (power) {
    // Changing a running timer restarts it on the hardware.
    if (mode === 'live') {
      busy = true; render();
      try { acceptState(await bluetooth.command(true, selectedMinutes)); }
      catch (error) { selectedMinutes = previous; toast(error.message, 9000); }
      finally { busy = false; }
    } else if (mode === 'demo') deadline = selectedMinutes ? performance.now() + selectedMinutes * 60000 : 0;
  }
  render();
});
$('demo-button').addEventListener('click', () => {
  if (mode === 'live') bluetooth.disconnect();
  mode = mode === 'demo' ? 'disconnected' : 'demo';
  power = false; deadline = 0; selectedMinutes = 0; render();
  if (mode === 'demo') toast('You’re exploring the demo. Switch on to see the glow.');
});
$('help-button').addEventListener('click', () => $('help-dialog').showModal());
for (const id of ['close-help', 'help-done']) $(id).addEventListener('click', () => $('help-dialog').close());
$('help-dialog').addEventListener('click', (event) => {
  const box = $('help-dialog').getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) $('help-dialog').close();
});
$('dismiss-toast').addEventListener('click', () => { $('toast').hidden = true; clearTimeout(toastTimeout); });
setInterval(() => {
  if (mode === 'demo' && power && deadline && remaining() === 0) { power = false; deadline = 0; render(); }
  else updateCountdown();
}, 250);
// No automatic pairing or reconnect: device selection always starts with your click.
render();
