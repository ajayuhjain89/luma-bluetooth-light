/* Luma: ESP32 Bluetooth Low Energy light controller.
 * Arduino IDE -> Boards Manager -> "esp32 by Espressif Systems" (3.x).
 * Uses the BLE library included in that core. No Wi-Fi or cloud credentials.
 */
#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#if __has_include("config.h")
#include "config.h"
#elif __has_include("config.example.h")
#include "config.example.h"
#else
// Defaults keep this sketch compilable when the .ino is copied on its own.
// Change LIGHT_PIN or ACTIVE_LOW here if your LED/relay uses different wiring.
constexpr uint8_t LIGHT_PIN = 2;
constexpr bool ACTIVE_LOW = false;
constexpr char DEVICE_NAME[] = "Luma Light";
#endif

constexpr char SERVICE_UUID[] = "e47d0001-7fc6-4e1a-a851-08dd89b4c135";
constexpr char CONTROL_UUID[] = "e47d0002-7fc6-4e1a-a851-08dd89b4c135";
constexpr char STATE_UUID[] = "e47d0003-7fc6-4e1a-a851-08dd89b4c135";
BLECharacteristic *stateCharacteristic;
portMUX_TYPE commandMux = portMUX_INITIALIZER_UNLOCKED;
volatile bool connected = false;
volatile bool commandWaiting = false;
volatile bool disconnectWaiting = false;
volatile bool nextPower = false;
volatile uint8_t nextMinutes = 0;
bool lightOn = false;
bool timerActive = false;
uint8_t currentMinutes = 0;
uint32_t timerDeadline = 0;
uint32_t lastNotify = 0;
bool restartAdvertising = false;
uint32_t advertisingAfter = 0;

void setOutput(bool on) {
  lightOn = on;
  digitalWrite(LIGHT_PIN, (on != ACTIVE_LOW) ? HIGH : LOW);
}
void publishState(bool notifyClient) {
  uint16_t seconds = 0;
  if (lightOn && timerActive) {
    const int32_t left = static_cast<int32_t>(timerDeadline - millis());
    if (left > 0) seconds = static_cast<uint16_t>((left + 999) / 1000);
  }
  uint8_t packet[5] = {1, static_cast<uint8_t>(lightOn), currentMinutes, static_cast<uint8_t>(seconds & 0xff), static_cast<uint8_t>(seconds >> 8)};
  stateCharacteristic->setValue(packet, sizeof(packet));
  if (notifyClient) stateCharacteristic->notify();
  lastNotify = millis();
}
class ConnectionCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *) override {
    portENTER_CRITICAL(&commandMux);
    connected = true;
    portEXIT_CRITICAL(&commandMux);
    Serial.println("Browser connected.");
  }
  void onDisconnect(BLEServer *) override {
    portENTER_CRITICAL(&commandMux);
    connected = false;
    commandWaiting = false;
    disconnectWaiting = true;
    portEXIT_CRITICAL(&commandMux);
    Serial.println("Browser disconnected; turning output off.");
  }
};
class ControlCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *characteristic) override {
    // Arduino-ESP32 2.x returns std::string; 3.x returns String. auto handles both.
    const auto value = characteristic->getValue();
    if (value.length() != 2) return;
    const uint8_t requestedPower = static_cast<uint8_t>(value[0]);
    const uint8_t minutes = static_cast<uint8_t>(value[1]);
    if (requestedPower > 1 || (minutes != 0 && minutes != 15 && minutes != 30 && minutes != 60)) return;
    portENTER_CRITICAL(&commandMux);
    if (connected) {
      nextPower = requestedPower == 1;
      nextMinutes = minutes;
      commandWaiting = true;
    }
    portEXIT_CRITICAL(&commandMux);
  }
};

void setup() {
  // Set the OFF level before enabling output; verify relay behavior at boot.
  digitalWrite(LIGHT_PIN, ACTIVE_LOW ? HIGH : LOW);
  pinMode(LIGHT_PIN, OUTPUT);
  setOutput(false);
  Serial.begin(115200);
  BLEDevice::init(DEVICE_NAME);
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ConnectionCallbacks());
  BLEService *service = server->createService(SERVICE_UUID);
  BLECharacteristic *control = service->createCharacteristic(CONTROL_UUID, BLECharacteristic::PROPERTY_WRITE);
  control->setCallbacks(new ControlCallbacks());
  stateCharacteristic = service->createCharacteristic(STATE_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  stateCharacteristic->addDescriptor(new BLE2902());
  publishState(false);
  service->start();
  BLEAdvertising *advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(SERVICE_UUID);
  advertising->setScanResponse(true);
  advertising->setMinPreferred(0x06);
  advertising->setMinPreferred(0x12);
  BLEDevice::startAdvertising();
  Serial.println("Luma ready. Open the website and connect to Luma Light.");
}

void loop() {
  bool isConnected, shouldDisconnect, hasCommand, requestedPower;
  uint8_t minutes;
  portENTER_CRITICAL(&commandMux);
  isConnected = connected;
  shouldDisconnect = disconnectWaiting;
  disconnectWaiting = false;
  hasCommand = commandWaiting;
  commandWaiting = false;
  requestedPower = nextPower;
  minutes = nextMinutes;
  portEXIT_CRITICAL(&commandMux);

  if (shouldDisconnect) {
    setOutput(false);
    timerActive = false;
    currentMinutes = 0;
    publishState(false);
    restartAdvertising = true;
    advertisingAfter = millis() + 300;
  } else if (hasCommand && isConnected) {
    setOutput(requestedPower);
    timerActive = requestedPower && minutes > 0;
    currentMinutes = requestedPower ? minutes : 0;
    timerDeadline = millis() + static_cast<uint32_t>(minutes) * 60000UL;
    // State is sent after GPIO is applied. Browser waits for this acknowledgement.
    publishState(true);
    Serial.printf("Output: %s; timer: %u minutes\n", lightOn ? "ON" : "OFF", timerActive ? minutes : 0);
  }
  if (lightOn && timerActive && static_cast<int32_t>(millis() - timerDeadline) >= 0) {
    setOutput(false);
    timerActive = false;
    currentMinutes = 0;
    publishState(isConnected);
    Serial.println("Timer elapsed. Output OFF.");
  }
  if (isConnected && millis() - lastNotify >= 1000) publishState(true);
  if (restartAdvertising && static_cast<int32_t>(millis() - advertisingAfter) >= 0) {
    if (!isConnected) BLEDevice::startAdvertising();
    restartAdvertising = false;
  }
  delay(10);
}
