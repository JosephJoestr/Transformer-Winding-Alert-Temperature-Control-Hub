import mqtt, { MqttClient } from 'mqtt';
import { ParsedTransformerData, parseTransformerJson } from '../types/TransformerData';

export interface MqttSettings {
  brokerUrl: string;
  port?: number;
  username: string;
  password?: string;
}

type Listener = (data: ParsedTransformerData) => void;

class MqttService {
  private client: MqttClient | null = null;
  private listeners = new Set<Listener>();

  constructor(private readonly settings: MqttSettings) {}

  connect() {
    if (this.client) return;
    if (!this.settings.brokerUrl) return;

    let url = this.settings.brokerUrl.trim();
    const port = this.settings.port;
    
    // Auto-detect and normalize protocol
    if (!url.includes('://')) {
      url = 'wss://' + url;
    } else if (url.startsWith('mqtt://')) {
      url = url.replace('mqtt://', 'ws://');
    } else if (url.startsWith('mqtts://')) {
      url = url.replace('mqtts://', 'wss://');
    }

    // Append WebSocket port and path (/mqtt) for HiveMQ Cloud secure websockets if missing
    const hasPort = /:\d+/.test(url);
    if (!hasPort) {
      const targetPort = port || 8884;
      let host = url.replace(/^(wss?:\/\/)/, '');
      const pathIndex = host.indexOf('/');
      let path = '/mqtt';
      if (pathIndex !== -1) {
        path = host.substring(pathIndex);
        host = host.substring(0, pathIndex);
      }
      url = `wss://${host}:${targetPort}${path}`;
    } else {
      if (!url.endsWith('/mqtt') && !url.includes('/mqtt?')) {
        url = url.replace(/\/$/, '') + '/mqtt';
      }
    }

    console.log('MQTT connecting to:', url);
    console.log('MQTT username:', this.settings.username);

    try {
      this.client = mqtt.connect(url, {
        username: this.settings.username,
        password: this.settings.password,
        reconnectPeriod: 5000,
      });

      this.client.on('connect', () => {
        console.log('MQTT connected!');
        this.client?.subscribe('transformer/T-WATCH-01/data');
      });

      this.client.on('error', (err) => {
        console.log('MQTT error:', err.message);
      });

      this.client.on('message', (_topic, message) => {
        try {
          let raw = message.toString();
          raw = raw.replace(/,\s*}/g, '}');
          raw = raw.replace(/,\s*,/g, ',');
          const json = JSON.parse(raw);
          const parsed = parseTransformerJson(json);
          if (parsed) {
            const liveReading = { ...parsed, timestamp: new Date() };
            this.listeners.forEach((l) => l(liveReading));
          }
        } catch (e) {
          console.log('MQTT parse error:', e);
        }
      });
    } catch (e: any) {
      console.warn('MQTT Connection failed to initialize:', e.message || e);
    }
  }

  onData(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publishTrip() {
    if (!this.client) return;
    this.client.publish('transformer/T-WATCH-01/control', JSON.stringify({ command: 'trip', relay: 1 }));
  }

  publishUntrip() {
    if (!this.client) return;
    this.client.publish('transformer/T-WATCH-01/control', JSON.stringify({ command: 'untrip', relay: 0 }));
  }

  disconnect() {
    this.client?.end(true);
    this.client = null;
    this.listeners.clear();
  }
}

export function createMqttService(settings: MqttSettings) {
  return new MqttService(settings);
}
