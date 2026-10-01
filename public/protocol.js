// Keep these UUIDs identical to firmware/luma/luma.ino.
export const SERVICE_UUID = 'e47d0001-7fc6-4e1a-a851-08dd89b4c135';
export const CONTROL_UUID = 'e47d0002-7fc6-4e1a-a851-08dd89b4c135';
export const STATE_UUID = 'e47d0003-7fc6-4e1a-a851-08dd89b4c135';
export const TIMER_OPTIONS = [0, 15, 30, 60];
export function encodeCommand(power, minutes = 0) {
  if (typeof power !== 'boolean' || !TIMER_OPTIONS.includes(minutes)) throw new Error('Invalid light command.');
  return new Uint8Array([power ? 1 : 0, power ? minutes : 0]);
}
export function decodeState(value) {
  if (!(value instanceof DataView) || value.byteLength !== 5 || value.getUint8(0) !== 1 || value.getUint8(1) > 1) throw new Error('This device has an incompatible Luma firmware.');
  const power = value.getUint8(1) === 1;
  const minutes = value.getUint8(2);
  const remainingSeconds = value.getUint16(3, true);
  if (!TIMER_OPTIONS.includes(minutes) || remainingSeconds > minutes * 60 || (!power && (remainingSeconds !== 0 || minutes !== 0))) throw new Error('Invalid device state.');
  return { power, minutes, remainingSeconds };
}
