# Luma · ESP32 Bluetooth light

A finished, responsive light-control website and matching ESP32 firmware. The browser talks straight to your nearby ESP32 using Bluetooth Low Energy (BLE). The switch animates the lamp after the ESP32 confirms its output state. The auto-off timer runs on the ESP32, so it continues even if the page closes. The website is a static Vercel deployment and needs no account, database, Wi-Fi, or paid service.

## What's included

- `public/` — complete website, local fonts, responsive styles, illustrated lamp, Bluetooth code, and demo mode.
- `firmware/luma/luma.ino` — ESP32 BLE light controller.
- `firmware/luma/config.example.h` — GPIO and output polarity settings.
- `tests/` — protocol and acknowledgement checks.
- `vercel.json` — static Vercel configuration and security headers.

## 1. Wire your light

The default firmware targets a **classic ESP32 DevKit with a simple LED on GPIO 2**. Board built-in LEDs differ; check your board's pinout. For an external LED, connect GPIO 2 → **220–330 Ω resistor** → LED anode (+), with LED cathode (−) to GND. If you use a relay module, connect its **logic input** to a suitable ESP32 GPIO and set `ACTIVE_LOW` if its input is active low. Power the relay according to its own specifications. Never connect mains voltage or a bare bulb directly to an ESP32 pin. Have a qualified person handle mains wiring.

ESP32-S2 has no Bluetooth. Some ESP32-C3/S3 boards have an addressable built-in RGB LED, which this simple GPIO sketch does not drive. Use an external ordinary LED / relay input or adapt the output driver for that board.

## 2. Flash the ESP32

1. Install **Arduino IDE** and the **esp32 by Espressif Systems** board package (3.x).
2. Open `firmware/luma/luma.ino` in Arduino IDE and select your exact ESP32 board and USB port.
3. The sketch works by itself with the default GPIO 2 LED setting, even if you copy only the `.ino` into a new Arduino sketch folder. For different hardware, copy `firmware/luma/config.example.h` to `firmware/luma/config.h` in the same folder as the `.ino`, then set `LIGHT_PIN` and `ACTIVE_LOW`. You can also edit the fallback defaults near the top of the `.ino` if using it alone.
4. Upload. Open Serial Monitor at **115200 baud** to see “Luma ready”. The board advertises as **Luma Light**.

The output starts off and turns off when the browser disconnects. It also switches off when the chosen timer expires. Only one Bluetooth controller should connect at a time. The example BLE service does not require pairing or a passkey, so use it in your own controlled space; add authenticated BLE pairing before using it in a shared/public space.

## 3. Try locally

Requires Node.js 22+ for the tiny local preview server. There are **no npm dependencies**.

```bash
npm run dev
```

Open `http://localhost:3000` in a compatible browser. Use **Explore demo** to inspect the design without hardware. Demo mode animates the website only. For real control, press **Connect your light** and choose **Luma Light** in the browser's device picker. Pairing must start from a click for browser security.

Web Bluetooth requires HTTPS (or localhost), Bluetooth enabled, a nearby powered ESP32, and a supported browser. Chrome on Android and supported Chrome/Edge desktop installations work. **Safari and iPhone browsers do not support this web connection.** Keep the website open near the ESP32; direct Bluetooth has the usual proximity limit. The website can be visited from anywhere, but it can control the light only while that browser is nearby and connected.

## 4. Deploy on Vercel

Upload the full project folder to a Git repository, then import it in Vercel. Set the **root directory to this folder** and leave the framework preset as **Other**. The included `vercel.json` sets the build and output directory. There are no environment variables to add. Vercel gives the site HTTPS automatically, which Web Bluetooth needs.

You can also run `vercel` from this directory if you use the Vercel CLI. You deploy only the website; flash the `.ino` file separately through Arduino IDE.

## How the switch works

The site writes a two-byte command (power + auto-off minutes) to a private BLE characteristic. The ESP32 sets the output pin, then notifies a separate state characteristic. The site checks this state before claiming the light changed. If Bluetooth disconnects or the write fails, the page shows a disconnected/error state and the ESP32 turns its output off. Available auto-off presets are 15, 30, 60 minutes, or “Stay on” while connected.

To verify the project locally, run `npm test` and `npm run build`. The design uses self-hosted Manrope and Cormorant Garamond under the bundled SIL Open Font License files.
