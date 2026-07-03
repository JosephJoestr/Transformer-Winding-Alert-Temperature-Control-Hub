# T-WATCH (Transformer Winding Alert & Temperature Control Hub)

## Project Overview
**T-WATCH** is an integrated IoT-based transformer monitoring and control system designed to enhance reliability, safety, and operational efficiency in industrial and utility environments. The system combines embedded hardware, a cross-platform mobile application, and a secure bidirectional communication layer to enable real-time data acquisition, intelligent diagnostics, and remote intervention.

Overall, T-WATCH presents a scalable and intelligent solution for modern transformer management by integrating real-time sensing, cloud communication, and user-centric application design. The system not only improves fault detection and response time but also contributes to predictive maintenance and enhanced asset lifecycle management.

---

## Key Features
* **Real-Time Data Acquisition:** Continuous monitoring of critical transformer parameters.
* **Autonomous Fail-Safe Protection:** Edge-level real-time processing that autonomously trips the relay when predefined thresholds are exceeded, preventing damage even without network connectivity.
* **Bidirectional Communication Layer:** Built on the MQTT protocol using HiveMQ Cloud as the broker, allowing the system to publish sensor data and subscribe to control topics for remote commands.
* **Cross-Platform Application:** Front-end built with React Native and Expo, supporting Android, iOS, and Web platforms.
* **Intelligent Diagnostics & Trend Analysis:** Comprehensive dashboards offering live data visualization, system health indicators, and advanced performance metrics.
* **Secure Remote Control:** Allows operators to execute commands (e.g., remote tripping or resetting) with built-in safety confirmation mechanisms to prevent accidental operations.
* **Offline Storage & Cloud Sync:** Supports offline data storage using local databases during low-connectivity, with automatic synchronization to Firebase when connectivity is restored.
* **Automated Reporting:** Generates downloadable reports in PDF format for ongoing maintenance and structural analysis.

---

## Hardware Components
* **Microcontroller:** ESP32 DevKit V1 / NodeMCU ESP32s
* **Temperature Sensor:** DS18B20
* **Voltage Sensor:** ZMPT101B
* **Current Sensors:** ACS712, SCT-013
* **Actuation & Alerts:** Relay Module, Buzzer
* **Display:** 16x2 LCD Display

---

## Monitored Parameters (Raw Data)
Acquired continuously by the hardware unit using dedicated analog and digital sensors:
* **Temperature**
* **Voltage**
* **Current**

---

## Calculated Parameters (App Dashboard)
Derived values and advanced diagnostics computed to provide deeper insight into transformer performance:
* **Efficiency (%)**
* **Copper Loss (Watts)**
* **Core Loss (Watts)**
* **Total Losses (Watts)**
* **Voltage Regulation (%)**
* **Load Percentage (%)**
* **Health Risk Score** (1-10 scale)
* **Insulation Health Index (%)** – *based on the IEEE thermal aging model*
* **Overload Impact Indicator** – *measures physical/thermal stress from overloading*
* **Input Power (Watts)**
* **Output Power (Watts)**

---

## Software & Cloud Architecture
* **Embedded Firmware:** Handles real-time threshold monitoring, fail-safe logic, and sensor polling.
* **Message Broker:** HiveMQ Cloud (MQTT Protocol).
* **Frontend Framework:** React Native (Expo).
* **Cloud Database & Sync:** Firebase.
