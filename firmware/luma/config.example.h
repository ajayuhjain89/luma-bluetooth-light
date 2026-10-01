#pragma once

// Copy this file to config.h beside luma.ino.
// Classic ESP32 DevKit onboard LEDs often use GPIO 2. Check your exact board.
// ESP32-C3/S3 RGB LEDs need a different driver: use an ordinary external LED
// or a compatible relay on a safe GPIO instead.
constexpr uint8_t LIGHT_PIN = 2;
constexpr bool ACTIVE_LOW = false; // Set true for a relay / LED that activates on LOW.
constexpr char DEVICE_NAME[] = "Luma Light";

// For this starter, the output switches OFF on Bluetooth disconnection.
// Only low-voltage LED / properly isolated relay-module inputs belong on GPIO.
