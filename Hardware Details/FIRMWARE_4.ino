#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <time.h>

// ================= WIFI & MQTT =================
const char* ssid = "TWATCH";
const char* password = "34563456";

const char* mqtt_server = "naman-e2858179.a02.usw2.aws.hivemq.cloud";
const int mqtt_port = 8883;

const char* mqtt_user = "twatch";
const char* mqtt_pass = "Twatch1234";

WiFiClientSecure espClient;
PubSubClient client(espClient);

const char* commandTopic = "transformer/T-WATCH-01/control";
const char* dataTopic = "transformer/T-WATCH-01/data";

// ================= TIME =================
// IST = UTC + 5:30. Change this if your transformer is in another timezone.
const long GMT_OFFSET_SEC = 5 * 3600 + 30 * 60;
const int DAYLIGHT_OFFSET_SEC = 0;

// ================= PINS =================
#define DS18B20_PIN     4
#define RELAY_PIN       25
#define VOLTAGE_PIN     34
#define CURRENT_PIN     35

// ================= THRESHOLDS =================
#define TEMP_THRESHOLD  55.0
#define TEMP_WARNING_THRESHOLD 45.0
#define VOLT_THRESHOLD  250.0
#define CURR_THRESHOLD  2.5

// ================= SENSOR CALIBRATION =================
#define ADC_REF_VOLTAGE 3.3
#define ADC_MAX_COUNTS  4095.0

#define RMS_SAMPLE_COUNT     500
#define RMS_SAMPLE_DELAY_US  200

// Tune this using your multimeter reading.
#define ZMPT101B_CALIBRATION 530.0

// ACS712 sensitivity:
// 5A module  = 0.185 V/A
// 20A module = 0.100 V/A
// 30A module = 0.066 V/A
#define ACS712_SENSITIVITY 0.100

#define VOLTAGE_NOISE_CUTOFF 5.0
#define CURRENT_NOISE_CUTOFF 0.10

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
String tripReason = "NORMAL";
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

// ================= TIME =================
String getTimestamp() {
  struct tm timeinfo;

  if (!getLocalTime(&timeinfo)) {
    return "Time not set";
  }

  char buffer[32];
  strftime(buffer, sizeof(buffer), "%a %d-%b-%Y %H:%M:%S", &timeinfo);
  return String(buffer);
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
    tripReason = "NORMAL";
    digitalWrite(RELAY_PIN, RELAY_OFF);
    showStatus("REMOTE RESET", "UNTRIPPED", 1500);

    Serial.println("Relay command executed: UNTRIP");
    return;
  }

  if (isTripCommand) {
    relayTripped = true;
    tripReason = "REMOTE TRIP";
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
  String status = "NORMAL";

  if (relayTripped) {
    status = "CRITICAL";
  } else if (temperature >= TEMP_WARNING_THRESHOLD) {
    status = "WARNING";
  }

  String payload = "{";
  payload += "\"timestamp\": \"" + getTimestamp() + "\",";
  payload += "\"status\":\"" + status + "\",";
  payload += "\"temp\":" + String(temperature, 1) + ",";
  payload += "\"current\":" + String(current, 2) + ",";
  payload += "\"voltage\":" + String(voltage, 1) + ",";
  payload += "\"fault\":\"" + tripReason + "\",";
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

float readACRmsFromADC(int pin) {
  double mean = 0;
  double m2 = 0;

  for (int i = 1; i <= RMS_SAMPLE_COUNT; i++) {
    double adcVoltage = (analogRead(pin) / ADC_MAX_COUNTS) * ADC_REF_VOLTAGE;

    double delta = adcVoltage - mean;
    mean += delta / i;

    double delta2 = adcVoltage - mean;
    m2 += delta * delta2;

    delayMicroseconds(RMS_SAMPLE_DELAY_US);
  }

  return sqrt(m2 / RMS_SAMPLE_COUNT);
}

void readVoltage() {
  float sensorRms = readACRmsFromADC(VOLTAGE_PIN);

  voltage = sensorRms * ZMPT101B_CALIBRATION;

  if (voltage < VOLTAGE_NOISE_CUTOFF) {
    voltage = 0;
  }
}

void readCurrent() {
  float sensorRms = readACRmsFromADC(CURRENT_PIN);

  current = sensorRms / ACS712_SENSITIVITY;

  if (current < CURRENT_NOISE_CUTOFF) {
    current = 0;
  }
}

// ================= PROTECTION =================
void tripSystem(String title, String reason) {
  if (relayTripped) return;

  relayTripped = true;
  tripReason = reason;

  digitalWrite(RELAY_PIN, RELAY_ON);

  showStatus(title, reason, 2000);

  Serial.print("Protection Trip: ");
  Serial.println(reason);
}

void checkProtection() {
  if (temperature > TEMP_THRESHOLD) {
    tripSystem("TEMP TRIP", "OVER TEMP");
    return;
  }

  if (voltage >= VOLT_THRESHOLD) {
    tripSystem("VOLTAGE TRIP", "OVER VOLT");
    return;
  }

  if (current > CURR_THRESHOLD) {
    tripSystem("CURRENT TRIP", "OVER CURR");
    return;
  }
}

// ================= DISPLAY =================
void displayData() {
  lcd.clear();

  if (relayTripped) {
    lcd.setCursor(0, 0);
    lcd.print("!! SYSTEM TRIP !!");
    lcd.setCursor(0, 1);
    lcd.print(tripReason);
    return;
  }

  if (temperature >= TEMP_WARNING_THRESHOLD) {
    lcd.setCursor(0, 0);
    lcd.print("TEMP PRE ALERT");
    lcd.setCursor(0, 1);
    lcd.print("TEMP:");
    lcd.print(temperature);
    lcd.print("C");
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
  configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET_SEC, "pool.ntp.org", "time.nist.gov");

  espClient.setInsecure();
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
}

// ================= LOOP =================
void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    configTime(GMT_OFFSET_SEC, DAYLIGHT_OFFSET_SEC, "pool.ntp.org", "time.nist.gov");
  }

  reconnectMQTT();
  client.loop();

  if (millis() - lastRead > 2000) {
    lastRead = millis();

    readTemperature();
    readVoltage();
    readCurrent();

    // If voltage is below 15V, treat system as OFF
    if (voltage < 10.0) {
      voltage = 0;
      current = 0;
    }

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
