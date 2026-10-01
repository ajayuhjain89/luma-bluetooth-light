import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { encodeCommand, decodeState, SERVICE_UUID, CONTROL_UUID, STATE_UUID } from '../public/protocol.js';
const state = (...bytes) => new DataView(Uint8Array.from(bytes).buffer);
test('commands encode binary power and supported hardware timer; OFF clears timer', () => {
  assert.deepEqual([...encodeCommand(true, 30)], [1, 30]);
  assert.deepEqual([...encodeCommand(false, 60)], [0, 0]);
  assert.throws(() => encodeCommand('on', 0));
  assert.throws(() => encodeCommand(true, 10));
});
test('device acknowledgement decodes little-endian timer and authoritative preset', () => {
  assert.deepEqual(decodeState(state(1, 1, 30, 0x08, 0x07)), { power: true, minutes: 30, remainingSeconds: 1800 });
  assert.deepEqual(decodeState(state(1, 0, 0, 0, 0)), { power: false, minutes: 0, remainingSeconds: 0 });
  assert.deepEqual(decodeState(state(1, 1, 0, 0, 0)), { power: true, minutes: 0, remainingSeconds: 0 });
});
test('malformed, incompatible, and contradictory device states are rejected', () => {
  for (const packet of [state(1), state(2, 1, 0, 0, 0), state(1, 2, 0, 0, 0), state(1, 0, 15, 1, 0), state(1, 1, 10, 0, 0), state(1, 1, 0, 1, 0), state(1, 1, 15, 0xff, 0xff)]) assert.throws(() => decodeState(packet));
});
test('web app and firmware share the same BLE UUIDs', async () => {
  const firmware = await readFile(new URL('../firmware/luma/luma.ino', import.meta.url), 'utf8');
  for (const uuid of [SERVICE_UUID, CONTROL_UUID, STATE_UUID]) assert.ok(firmware.includes(uuid));
});
