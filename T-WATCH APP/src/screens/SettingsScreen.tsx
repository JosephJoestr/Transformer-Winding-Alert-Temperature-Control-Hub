import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { signOut } from '../services/firebase';
import { useSettings } from '../context/SettingsContext';

export const SettingsScreen: React.FC = () => {
  const { settings, setHiveMq, setUnit, setIntervalSeconds, setTransformer } = useSettings();
  const [brokerUrl, setBrokerUrl] = useState(settings.hiveMq.brokerUrl);
  const [port, setPort] = useState(String(settings.hiveMq.port));
  const [token, setToken] = useState(settings.hiveMq.token);
  const [password, setPassword] = useState(settings.hiveMq.password ?? '');
  const [inputVoltage, setInputVoltage] = useState(String(settings.transformer.inputVoltage));
  const [inputCurrent, setInputCurrent] = useState(String(settings.transformer.inputCurrent));
  const [ratedCurrent, setRatedCurrent] = useState(String(settings.transformer.ratedCurrent));

  const onSaveHiveMq = async () => {
    try {
      let formattedUrl = brokerUrl.trim();
      if (formattedUrl && !formattedUrl.includes('://')) {
        formattedUrl = 'wss://' + formattedUrl;
        setBrokerUrl(formattedUrl);
      }
      await setHiveMq({
        brokerUrl: formattedUrl,
        port: Number(port) || 8883,
        token: token.trim(),
        password: password.trim(),
      });
      Alert.alert('Success', 'Broker settings saved!');
    } catch {
      Alert.alert('Error', 'Failed to save settings.');
    }
  };

  const onSaveTransformer = async () => {
    try {
      await setTransformer({
        inputVoltage: Number(inputVoltage) || 230,
        inputCurrent: Number(inputCurrent) || 10,
        ratedCurrent: Number(ratedCurrent) || 10,
      });
      Alert.alert('Success', 'Transformer parameters saved!');
    } catch {
      Alert.alert('Error', 'Failed to save transformer parameters.');
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      {/* HiveMQ */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>HiveMQ Broker</Text>
        <Text style={styles.label}>Broker URL</Text>
        <TextInput
          style={styles.input}
          placeholder="wss://your-broker.hivemq.cloud:8884/mqtt"
          placeholderTextColor="#a3a6a9"
          value={brokerUrl}
          onChangeText={setBrokerUrl}
          autoCapitalize="none"
        />
        <Text style={styles.label}>Port</Text>
        <TextInput
          style={styles.input}
          placeholder="8883"
          placeholderTextColor="#a3a6a9"
          keyboardType="numeric"
          value={port}
          onChangeText={setPort}
        />
        <Text style={styles.label}>Username</Text>
        <TextInput
          style={styles.input}
          placeholder="your-hivemq-username"
          placeholderTextColor="#a3a6a9"
          value={token}
          onChangeText={setToken}
          autoCapitalize="none"
        />
        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          placeholder="your-hivemq-password"
          placeholderTextColor="#a3a6a9"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
        />
        <TouchableOpacity style={styles.saveButton} onPress={onSaveHiveMq}>
          <Text style={styles.saveButtonText}>Save Broker Settings</Text>
        </TouchableOpacity>
      </View>

      {/* Transformer Parameters */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Transformer Parameters</Text>
        <Text style={styles.cardSubtitle}>
          Enter the rated input parameters of your transformer for System Check calculations.
        </Text>
        <Text style={styles.label}>Input Voltage (V)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 230"
          placeholderTextColor="#a3a6a9"
          keyboardType="numeric"
          value={inputVoltage}
          onChangeText={setInputVoltage}
        />
        <Text style={styles.label}>Input Current (A)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 10"
          placeholderTextColor="#a3a6a9"
          keyboardType="numeric"
          value={inputCurrent}
          onChangeText={setInputCurrent}
        />
        <Text style={styles.label}>Rated Current (A)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 10"
          placeholderTextColor="#a3a6a9"
          keyboardType="numeric"
          value={ratedCurrent}
          onChangeText={setRatedCurrent}
        />
        <TouchableOpacity style={styles.saveButton} onPress={onSaveTransformer}>
          <Text style={styles.saveButtonText}>Save Transformer Parameters</Text>
        </TouchableOpacity>
      </View>

      {/* Temperature Unit */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Temperature Unit</Text>
        <View style={styles.chipRow}>
          <TouchableOpacity
            style={[styles.chip, settings.unit === 'C' && styles.chipActive]}
            onPress={() => setUnit('C')}
          >
            <Text style={[styles.chipText, settings.unit === 'C' && styles.chipTextActive]}>°C Celsius</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chip, settings.unit === 'F' && styles.chipActive]}
            onPress={() => setUnit('F')}
          >
            <Text style={[styles.chipText, settings.unit === 'F' && styles.chipTextActive]}>°F Fahrenheit</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Data Interval */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Data Interval</Text>
        <Text style={styles.intervalText}>Current: {settings.intervalSeconds}s</Text>
        <View style={styles.chipRow}>
          {[1, 5, 10, 30, 60].map((sec) => (
            <TouchableOpacity
              key={sec}
              style={[styles.chip, settings.intervalSeconds === sec && styles.chipActive]}
              onPress={() => setIntervalSeconds(sec)}
            >
              <Text style={[styles.chipText, settings.intervalSeconds === sec && styles.chipTextActive]}>
                {sec}s
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Field Note */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Field Note</Text>
        <Text style={styles.noteText}>
          ESP32 uses WiFiManager. At the transformer site, scan the QR code on the enclosure to connect to the correct WiFi network.
        </Text>
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={signOut}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>

    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7f7f7' },
  content: { padding: 16, gap: 12 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 16,
    borderWidth: 1,
    borderColor: '#d4d4d4',
  },
  sectionTitle: { fontSize: 15, fontWeight: '600', color: '#1a1a1a', marginBottom: 4 },
  cardSubtitle: { fontSize: 12, color: '#5c5c5c', marginBottom: 12, lineHeight: 18 },
  label: { fontSize: 12, color: '#5c5c5c', marginBottom: 6, marginTop: 4 },
  input: {
    backgroundColor: '#f0f0f0',
    color: '#1a1a1a',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    fontSize: 14,
  },
  saveButton: {
    backgroundColor: '#262626',
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  saveButtonText: { color: '#f7f7f7', fontWeight: '600' },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    backgroundColor: '#f0f0f0',
  },
  chipActive: { backgroundColor: '#262626', borderColor: '#262626' },
  chipText: { color: '#5c5c5c', fontWeight: '500' },
  chipTextActive: { color: '#f7f7f7' },
  intervalText: { fontSize: 13, color: '#5c5c5c', marginBottom: 8 },
  noteText: { fontSize: 13, color: '#5c5c5c', lineHeight: 20 },
  logoutButton: {
    backgroundColor: '#ef4444',
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
  },
  logoutText: { color: '#ffffff', fontWeight: '600', fontSize: 15 },
});
