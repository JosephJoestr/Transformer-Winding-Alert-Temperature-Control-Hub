// ============================================================
//  T-WATCH — FINAL VERSION (Improved & Safer)
// ============================================================

#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <OneWire.h>
#include <DallasTemperature.h>

// ─── PIN DEFINITIONS ─────────────────────────────────────────
#define DS18B20_PIN    4
#define CURRENT_PIN   33
#define VOLTAGE_PIN   34
#define RELAY_PIN     32

// ─── RELAY LOGIC (EXPLICIT & SAFE) ─────────────────────────── 
#define RELAY_ON  LOW
#define RELAY_OFF HIGH

// ─── THRESHOLDS ──────────────────────────────────────────────
#define TEMP_THRESHOLD   50.0
#define TEMP_RESET       45.0   // hysteresis

#define MAX_CURRENT      10.0   // amps
#define MAX_VOLTAGE      260.0
#define MIN_VOLTAGE      180.0

// ─── ACS712 CALIBRATION ──────────────────────────────────────
#define ACS712_SENSITIVITY  0.185
#define ACS712_VREF         1.65

// ─── ZMPT101B CALIBRATION ────────────────────────────────────
#define VOLT_CALIBRATION    0.5

// ─── LCD ─────────────────────────────────────────────────────
LiquidCrystal_I2C lcd(0x27, 16, 2);

// ─── DS18B20 ────────────────────────────────────────────────
OneWire oneWire(DS18B20_PIN);
DallasTemperature sensors(&oneWire);

// ─── GLOBALS ─────────────────────────────────────────────────
float temperature = 0.0;
float voltage     = 0.0;
float current     = 0.0;
float power       = 0.0;

bool relayTripped = false;

int currentScreen = 0;
const int TOTAL_SCREENS = 6;

unsigned long lastScreenSwitch = 0;
unsigned long lastSensorRead   = 0;

const long SCREEN_INTERVAL = 3000;
const long SENSOR_INTERVAL = 2000;

// ════════════════════════════════════════════════════════════
// SETUP
// ════════════════════════════════════════════════════════════
void setup() {
  Serial.begin(115200);

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF);

  Wire.begin(21, 22);
  lcd.init();
  lcd.backlight();

  lcd.setCursor(2, 0);
  lcd.print("T-WATCH FINAL");
  lcd.setCursor(1, 1);
  lcd.print("Initializing...");
  delay(2000);
  lcd.clear();

  sensors.begin();

  Serial.println("SYSTEM READY");
}

// ════════════════════════════════════════════════════════════
// MAIN LOOP
// ════════════════════════════════════════════════════════════
void loop() {
  unsigned long now = millis();

  if (now - lastSensorRead >= SENSOR_INTERVAL) {
    lastSensorRead = now;

    readTemperature();
    readCurrent();
    readVoltage();

    power = voltage * current;

    checkProtection();
    printSerial();
  }

  if (now - lastScreenSwitch >= SCREEN_INTERVAL) {
    lastScreenSwitch = now;

    if (!relayTripped) {
      currentScreen = (currentScreen + 1) % TOTAL_SCREENS;
    }

    showScreen(currentScreen);
  }
}

// ════════════════════════════════════════════════════════════
// SENSOR FUNCTIONS
// ════════════════════════════════════════════════════════════
void readTemperature() {
  sensors.requestTemperatures();
  float t = sensors.getTempCByIndex(0);
  if (t != DEVICE_DISCONNECTED_C) {
    temperature = t;
  }
}

void readCurrent() {
  long sum = 0;
  int samples = 1000;

  for (int i = 0; i < samples; i++) {
    int raw = analogRead(CURRENT_PIN);
    float v = (raw / 4095.0) * 3.3;
    float a = (v - ACS712_VREF) / ACS712_SENSITIVITY;

    sum += (long)(a * a * 1000);
    delayMicroseconds(50);
  }

  current = sqrt((float)sum / samples / 1000.0);

  if (current < 0.05) current = 0.0;
}

void readVoltage() {
  long sum = 0;
  int samples = 1000;

  for (int i = 0; i < samples; i++) {
    int raw = analogRead(VOLTAGE_PIN);
    float v = (raw / 4095.0) * 3.3;
    float centered = v - 1.65;

    sum += (long)(centered * centered * 1000);
    delayMicroseconds(50);
  }

  float vrms = sqrt((float)sum / samples / 1000.0);
  voltage = vrms * VOLT_CALIBRATION * 100.0;

  if (voltage < 5.0) voltage = 0.0;
}

// ════════════════════════════════════════════════════════════
// PROTECTION LOGIC (UPGRADED)
// ════════════════════════════════════════════════════════════
void checkProtection() {

  // TRIP CONDITIONS
  if (!relayTripped) {

    if (temperature > TEMP_THRESHOLD) {
      tripRelay("TEMP");
    }

    else if (current > MAX_CURRENT) {
      tripRelay("CURRENT");
    }

    else if (voltage > MAX_VOLTAGE || voltage < MIN_VOLTAGE) {
      tripRelay("VOLTAGE");
    }
  }

  // AUTO RESET (HYSTERESIS)
  else {
    if (temperature < TEMP_RESET &&
        current < MAX_CURRENT &&
        voltage < MAX_VOLTAGE &&
        voltage > MIN_VOLTAGE) {

      relayTripped = false;
      digitalWrite(RELAY_PIN, RELAY_OFF);
      Serial.println("[RELAY] AUTO RESET");
    }
  }
}

void tripRelay(const char* reason) {
  relayTripped = true;
  digitalWrite(RELAY_PIN, RELAY_ON);

  Serial.print("[TRIP] Reason: ");
  Serial.println(reason);

  currentScreen = 0;
  showScreen(0);
}

// ════════════════════════════════════════════════════════════
// LCD DISPLAY (LESS FLICKER)
// ════════════════════════════════════════════════════════════
void showScreen(int screen) {

  lcd.setCursor(0, 0);
  lcd.print("                ");
  lcd.setCursor(0, 1);
  lcd.print("                ");

  lcd.setCursor(0, 0);

  if (relayTripped) {
    lcd.print("!!! TRIPPED !!!");
    lcd.setCursor(0, 1);
    lcd.print("CHECK SYSTEM   ");
    return;
  }

  switch (screen) {

    case 0:
      lcd.print("TEMP:");
      lcd.setCursor(0, 1);
      lcd.print(temperature); lcd.print(" C");
      break;

    case 1:
      lcd.print("VOLTAGE:");
      lcd.setCursor(0, 1);
      lcd.print(voltage); lcd.print(" V");
      break;

    case 2:
      lcd.print("CURRENT:");
      lcd.setCursor(0, 1);
      lcd.print(current); lcd.print(" A");
      break;

    case 3:
      lcd.print("POWER:");
      lcd.setCursor(0, 1);
      lcd.print(power); lcd.print(" W");
      break;

    case 4:
      lcd.print("STATUS:");
      lcd.setCursor(0, 1);
      lcd.print("NORMAL");
      break;

    case 5:
      lcd.print("RELAY:");
      lcd.setCursor(0, 1);
      lcd.print("ACTIVE");
      break;
  }
}

// ════════════════════════════════════════════════════════════
// SERIAL DEBUG
// ════════════════════════════════════════════════════════════
void printSerial() {
  Serial.printf("T:%.1fC V:%.1fV I:%.2fA P:%.1fW %s\n",
    temperature, voltage, current, power,
    relayTripped ? "[TRIPPED]" : "[OK]");
}