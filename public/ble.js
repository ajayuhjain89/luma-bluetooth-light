import { SERVICE_UUID, CONTROL_UUID, STATE_UUID, encodeCommand, decodeState } from './protocol.js';

export class LumaBluetooth extends EventTarget {
  device = null;
  control = null;
  state = null;
  connecting = false;
  pending = null;
  lastState = null;
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  supported() { return !!globalThis.navigator?.bluetooth && globalThis.isSecureContext; }
  async connect() {
    if (this.connecting || this.connected) return;
    if (!this.supported()) throw new Error('Open Luma in Chrome on Android, or Chrome / Edge on a supported desktop. Safari and iPhone browsers do not support Web Bluetooth.');
    this.connecting = true;
    try {
      // requestDevice is the first asynchronous operation: preserve the click gesture.
      const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [SERVICE_UUID] }] });
      this.device = device;
      device.addEventListener('gattserverdisconnected', this.onDisconnect);
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(SERVICE_UUID);
      this.control = await service.getCharacteristic(CONTROL_UUID);
      this.state = await service.getCharacteristic(STATE_UUID);
      this.state.addEventListener('characteristicvaluechanged', this.onState);
      await this.state.startNotifications();
      this.accept(await this.state.readValue());
      this.emit('connected', { name: device.name || 'Luma Light' });
    } catch (error) {
      this.disconnect();
      if (error.name === 'NotFoundError') throw new Error('No light selected. Keep your ESP32 powered on and choose “Luma Light”.');
      throw error;
    } finally { this.connecting = false; }
  }
  get connected() { return !!this.device?.gatt?.connected && !!this.control && !!this.state; }
  onState = (event) => {
    try { this.accept(event.target.value); }
    catch (error) { this.emit('error', error.message); this.disconnect(); }
  };
  accept(value) {
    const state = decodeState(value);
    this.lastState = state;
    this.emit('state', state);
    const pending = this.pending;
    if (pending && state.power === pending.power && state.minutes === (pending.power ? pending.minutes : 0) && (!state.power || (pending.minutes === 0 ? state.remainingSeconds === 0 : state.remainingSeconds > 0 && Math.abs(state.remainingSeconds - pending.minutes * 60) <= 5))) {
      clearTimeout(pending.timeout);
      this.pending = null;
      pending.resolve(state);
    }
  }
  async command(power, minutes) {
    if (!this.connected) throw new Error('Connect your light first.');
    if (this.pending) throw new Error('Wait for the light to confirm the previous change.');
    const bytes = encodeCommand(power, minutes);
    let record;
    const confirmed = new Promise((resolve, reject) => {
      record = { power, minutes, resolve, reject, timeout: null };
      record.timeout = setTimeout(() => {
        if (this.pending === record) this.pending = null;
        reject(new Error('The light did not confirm the change. Reconnect and try again.'));
      }, 5000);
      this.pending = record;
    });
    // Attach immediately so a disconnect during a write cannot cause an unhandled rejection.
    confirmed.catch(() => {});
    try {
      await this.control.writeValueWithResponse(bytes);
      return await confirmed;
    } catch (error) {
      if (this.pending === record) { clearTimeout(record.timeout); this.pending = null; record.reject(error); }
      throw error;
    }
  }
  onDisconnect = () => {
    this.cleanup();
    this.emit('disconnected');
  };
  cleanup() {
    this.state?.removeEventListener('characteristicvaluechanged', this.onState);
    this.device?.removeEventListener('gattserverdisconnected', this.onDisconnect);
    if (this.pending) {
      clearTimeout(this.pending.timeout);
      this.pending.reject(new Error('Bluetooth disconnected. The light switches off when the connection is lost.'));
      this.pending = null;
    }
    this.control = null; this.state = null; this.lastState = null; this.device = null;
  }
  disconnect() {
    const device = this.device;
    this.cleanup();
    if (device?.gatt?.connected) device.gatt.disconnect();
    this.emit('disconnected');
  }
}
