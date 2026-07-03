#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <OneWire.h>
#include <DallasTemperature.h>

// ================= WIFI & MQTT =================
const char* ssid = "ESP_TEST";
const char* password = "34563456";

const char* mqtt_server = "naman-bb7b90a6.a02.usw2.aws.hivemq.cloud";
const int mqtt_port = 8883;

const char* mqtt_user = "twatch";
const char* mqtt_pass = "Twatch1234";

WiFiClientSecure espClient;
PubSubClient client(espClient);

const char* commandTopic = "transformer/T-WATCH-01/control";
const char* dataTopic = "transformer/T-WATCH-01/data";

// ================= PINS =================
#define DS18B20_PIN     4
#define RELAY_PIN       25
#define VOLTAGE_PIN     34
#define CURRENT_PIN     35

// ================= THRESHOLDS =================
#define TEMP_THRESHOLD  55.0
#define VOLT_THRESHOLD  250.0
#define CURR_THRESHOLD  2.5

#define RELAY_ON  LOW
#define RELAY_OFF HIGH

// ================= OBJECTS =================
LiquidCrystal_I2C lcd(0x27, 16, 2);
OneWire oneWire(DS18B20_PIN);
DallasTemperature sensors(&oneWire);

// ================= VARIABLES =================
float temperature = 0;
float voltage = 0;
float current = 0;
float power = 0;

bool relayTripped = false;
int screen = 0;

unsigned long lastSwitch = 0;
unsigned long lastRead = 0;
unsigned long lastPublish = 0;
unsigned long lastMqttRetry = 0;

unsigned long statusUntil = 0;

// ================= LCD STATUS =================
void showStatus(String l1, String l2, int duration = 1500) {
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print(l1);
  lcd.setCursor(0, 1);
  lcd.print(l2);
  statusUntil = millis() + duration;
}

// ================= MQTT CALLBACK =================
void callback(char* topic, byte* payload, unsigned int length) {
  String message = "";

  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }

  Serial.print("MQTT Topic: ");
  Serial.println(topic);
  Serial.print("MQTT Command Received: ");
  Serial.println(message);

  if (String(topic) != commandTopic) {
    return;
  }

  message.toLowerCase();

  bool isUntripCommand =
    message.indexOf("untrip") >= 0 ||
    message.indexOf("\"relay\":0") >= 0 ||
    message.indexOf("\"relay\": 0") >= 0;

  bool isTripCommand =
    (
      message.indexOf("trip") >= 0 &&
      message.indexOf("untrip") < 0
    ) ||
    message.indexOf("\"relay\":1") >= 0 ||
    message.indexOf("\"relay\": 1") >= 0;

  if (isUntripCommand) {
    relayTripped = false;
    digitalWrite(RELAY_PIN, RELAY_OFF);
    showStatus("REMOTE RESET", "UNTRIPPED", 1500);

    Serial.println("Relay command executed: UNTRIP");
    return;
  }

  if (isTripCommand) {
    relayTripped = true;
    digitalWrite(RELAY_PIN, RELAY_ON);
    showStatus("REMOTE TRIP", "ACTIVATED", 1500);

    Serial.println("Relay command executed: TRIP");
    return;
  }

  Serial.println("Unknown relay command ignored");
}

// ================= WIFI =================
void connectWiFi() {
  showStatus("Connecting WiFi", "Please wait...");

  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);

  int attempts = 0;

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    attempts++;

    if (attempts > 40) {
      Serial.println("\nRetrying WiFi...");
      showStatus("WiFi Failed", "Retrying...");

      WiFi.disconnect(true);
      delay(1000);
      WiFi.begin(ssid, password);
      attempts = 0;
    }
  }

  Serial.println("\nWiFi Connected!");
  Serial.println(WiFi.localIP());

  showStatus("WiFi Connected", WiFi.localIP().toString(), 2000);
}

// ================= MQTT =================
void reconnectMQTT() {
  if (client.connected()) return;

  if (millis() - lastMqttRetry < 3000) return;
  lastMqttRetry = millis();

  showStatus("MQTT Connecting", "...");

  if (client.connect("ESP32Client", mqtt_user, mqtt_pass)) {
    Serial.println("MQTT Connected");

    client.subscribe(commandTopic);

    Serial.print("Subscribed to: ");
    Serial.println(commandTopic);

    showStatus("MQTT Connected", "Broker OK", 1500);
  } else {
    Serial.print("MQTT Failed: ");
    Serial.println(client.state());

    showStatus("MQTT Failed", "Retrying...", 1500);
  }
}

// ================= MQTT PUBLISH =================
void publishData() {
  String status = relayTripped ? "CRITICAL" : "NORMAL";

  String payload = "{";
  payload += "\"timestamp\":\"2026-04-26T10:30:00Z\",";
  payload += "\"status\":\"" + status + "\",";
  payload += "\"temp\":" + String(temperature, 1) + ",";
  payload += "\"current\":" + String(current, 2) + ",";
  payload += "\"voltage\":" + String(voltage, 1) + ",";
  payload += "\"relay\":" + String(relayTripped ? 1 : 0);
  payload += "}";

  client.publish(dataTopic, payload.c_str());

  Serial.println("Published:");
  Serial.println(payload);

  showStatus("Data Sent", "MQTT OK", 800);
}

// ================= SENSORS =================
void readTemperature() {
  sensors.requestTemperatures();
  float t = sensors.getTempCByIndex(0);
  if (t != DEVICE_DISCONNECTED_C) temperature = t;
}

void readVoltage() {
  int raw = analogRead(VOLTAGE_PIN);
  voltage = (raw / 4095.0) * 250.0;
}

void readCurrent() {
  int raw = analogRead(CURRENT_PIN);

  float voltageOut = (raw / 4095.0) * 3.3;

  float offset = 2.5;
  float sensitivity = 0.185;

  current = (voltageOut - offset) / sensitivity;
  if (current < 0) current = -current;
}

// ================= PROTECTION =================
void checkProtection() {
  if (temperature > TEMP_THRESHOLD && !relayTripped) {
    relayTripped = true;
    digitalWrite(RELAY_PIN, RELAY_ON);

    showStatus("!! SYSTEM TRIP !!", "Check System", 2000);
  }
}

// ================= DISPLAY =================
void displayData() {
  lcd.clear();

  if (relayTripped) {
    lcd.setCursor(0, 0);
    lcd.print("!! SYSTEM TRIP !!");
    lcd.setCursor(0, 1);
    lcd.print("CHECK SYSTEM");
    return;
  }

  switch (screen) {
    case 0:
      lcd.print("TEMP:");
      lcd.print(temperature);
      lcd.print("C");
      break;

    case 1:
      lcd.print("VOLT:");
      lcd.print(voltage);
      lcd.print("V");
      break;

    case 2:
      lcd.print("CURR:");
      lcd.print(current);
      lcd.print("A");
      break;

    case 3:
      lcd.print("POWER:");
      lcd.print(power);
      lcd.print("W");
      break;

    case 4:
      lcd.print("STATUS: NORMAL");
      break;
  }
}

// ================= SETUP =================
void setup() {
  Serial.begin(115200);

  WiFi.setSleep(false);

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF);

  lcd.init();
  lcd.backlight();

  sensors.begin();

  showStatus("T-WATCH START", "Initializing", 2000);

  connectWiFi();

  espClient.setInsecure();
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
}

// ================= LOOP =================
void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  reconnectMQTT();
  client.loop();

  if (millis() - lastRead > 2000) {
    lastRead = millis();

    readTemperature();
    readVoltage();
    readCurrent();

    power = voltage * current;
    checkProtection();
  }

  if (millis() - lastPublish > 3000) {
    lastPublish = millis();
    publishData();
  }

  if (millis() > statusUntil) {
    if (millis() - lastSwitch > 3000) {
      lastSwitch = millis();
      if (!relayTripped) screen = (screen + 1) % 5;
      displayData();
    }
  }
}
