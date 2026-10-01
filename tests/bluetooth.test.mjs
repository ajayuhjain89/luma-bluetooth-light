import test from 'node:test';
import assert from 'node:assert/strict';
import { LumaBluetooth } from '../public/ble.js';

function packet(power, minutes = 0, seconds = 0) { return new DataView(Uint8Array.from([1, Number(power), minutes, seconds & 255, seconds >> 8]).buffer); }
function mockConnection(controller, write) {
  controller.device = { gatt: { connected: true }, removeEventListener() {} };
  controller.control = { writeValueWithResponse: write };
  controller.state = { removeEventListener() {} };
}
test('write completion alone never counts as confirmed power', async () => {
  const light = new LumaBluetooth();
  mockConnection(light, async () => {});
  let settled = false;
  const command = light.command(true, 15).then(() => { settled = true; });
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(settled, false);
  light.accept(packet(false));
  assert.equal(settled, false);
  light.accept(packet(true, 15, 900));
  await command;
  assert.equal(settled, true);
});
test('disconnect rejects an in-flight command and clears GATT references', async () => {
  const light = new LumaBluetooth();
  mockConnection(light, async () => {});
  const command = light.command(true, 0);
  const rejected = assert.rejects(command, /disconnected/);
  light.onDisconnect();
  await rejected;
  assert.equal(light.connected, false);
  assert.equal(light.pending, null);
});
test('failed writes clear pending state so the user can retry', async () => {
  const light = new LumaBluetooth();
  mockConnection(light, async () => { throw new Error('GATT write failed'); });
  await assert.rejects(light.command(true, 0), /GATT write failed/);
  assert.equal(light.pending, null);
});
test('a stale timer notification does not acknowledge a timer restart', async () => {
  const light = new LumaBluetooth();
  mockConnection(light, async () => {});
  const command = light.command(true, 30);
  light.accept(packet(true, 30, 600));
  assert.notEqual(light.pending, null);
  light.accept(packet(true, 30, 1800));
  await command;
  assert.equal(light.pending, null);
});
