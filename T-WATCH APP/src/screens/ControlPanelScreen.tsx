import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSettings } from '../context/SettingsContext';
import { createMqttService } from '../services/mqttService';

const INSTRUCTIONS = [
  'Verify user authorization and secure login before initiating control action.',
  'Confirm stable communication with the transformer monitoring device.',
  'Review real-time voltage, current, and temperature parameters.',
  'Ensure tripping is justified based on fault condition or operational requirement.',
  'Assess impact on connected loads and downstream systems.',
  'Confirm no maintenance or manual intervention is in progress.',
  'Ensure no personnel are exposed to risk due to sudden power disconnection.',
  'Avoid repeated or rapid commands within a short time interval.',
  'Verify that system interlocks and safety conditions permit remote control.',
  'Proceed only after acknowledging full responsibility for the operation.',
];

export const ControlPanelScreen: React.FC = () => {
  const { settings } = useSettings();
  const [acknowledged, setAcknowledged] = useState(false);
  const mqttRef = useRef<ReturnType<typeof createMqttService> | null>(null);

  const getMqtt = () => {
    if (!mqttRef.current) {
      const service = createMqttService({
        brokerUrl: settings.hiveMq.brokerUrl,
        port: settings.hiveMq.port,
        username: settings.hiveMq.token,
        password: settings.hiveMq.password,
      });

      service.connect();
      mqttRef.current = service;
    }

    return mqttRef.current;
  };

  const onTrip = () => {
    if (!acknowledged) return;

    Alert.alert(
      'Confirm Trip',
      'Are you sure you want to send the TRIP command to the transformer?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: 'destructive',
          onPress: () => {
            getMqtt().publishTrip();
            Alert.alert('Command Sent', 'Trip command has been sent to the transformer.');
            setAcknowledged(false);
          },
        },
      ]
    );
  };

  const onUntrip = () => {
    if (!acknowledged) return;

    Alert.alert(
      'Confirm Untrip',
      'Are you sure you want to send the UNTRIP command to the transformer?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: 'default',
          onPress: () => {
            getMqtt().publishUntrip();
            Alert.alert('Command Sent', 'Untrip command has been sent to the transformer.');
            setAcknowledged(false);
          },
        },
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Ionicons name="warning-outline" size={24} color="#ef4444" />
        <Text style={styles.headerTitle}>Remote Control Panel</Text>
        <Text style={styles.headerSubtitle}>
          This panel allows remote tripping and untripping of the transformer.
          Read all instructions carefully before proceeding.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Pre-Operation Checklist</Text>
        {INSTRUCTIONS.map((instruction, index) => (
          <View key={index} style={styles.instructionRow}>
            <View style={styles.bullet}>
              <Text style={styles.bulletText}>{index + 1}</Text>
            </View>
            <Text style={styles.instructionText}>{instruction}</Text>
          </View>
        ))}
      </View>

      <TouchableOpacity
        style={[styles.checkboxCard, acknowledged && styles.checkboxCardActive]}
        onPress={() => setAcknowledged(!acknowledged)}
        activeOpacity={0.8}
      >
        <View style={[styles.checkbox, acknowledged && styles.checkboxChecked]}>
          {acknowledged && <Ionicons name="checkmark" size={16} color="#ffffff" />}
        </View>
        <Text style={[styles.checkboxText, acknowledged && styles.checkboxTextActive]}>
          I acknowledge responsibility and confirm that the control action is necessary and safe to execute.
        </Text>
      </TouchableOpacity>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Control Action</Text>
        <Text style={styles.controlNote}>
          {acknowledged
            ? 'Acknowledgement confirmed. You may now proceed with a control action.'
            : 'You must acknowledge the checklist above before control actions are enabled.'}
        </Text>

        <TouchableOpacity
          style={[styles.tripButton, !acknowledged && styles.buttonDisabled]}
          onPress={onTrip}
          disabled={!acknowledged}
          activeOpacity={0.8}
        >
          <Ionicons name="flash-outline" size={20} color={acknowledged ? '#ffffff' : '#a3a6a9'} />
          <Text style={[styles.buttonText, !acknowledged && styles.buttonTextDisabled]}>
            Trip Relay
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.untripButton, !acknowledged && styles.buttonDisabled]}
          onPress={onUntrip}
          disabled={!acknowledged}
          activeOpacity={0.8}
        >
          <Ionicons name="power" size={20} color={acknowledged ? '#ffffff' : '#a3a6a9'} />
          <Text style={[styles.buttonText, !acknowledged && styles.buttonTextDisabled]}>
            Untrip Relay
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.warningCard}>
        <Ionicons name="alert-circle-outline" size={18} color="#ef4444" />
        <Text style={styles.warningText}>
          Improper use of remote control may result in equipment damage or personnel injury.
          Always follow safety protocols.
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f7f7f7',
  },
  content: {
    padding: 16,
    gap: 12,
  },
  headerCard: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 16,
    borderWidth: 1,
    borderColor: '#ef4444',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  headerSubtitle: {
    fontSize: 13,
    color: '#5c5c5c',
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 16,
    borderWidth: 1,
    borderColor: '#d4d4d4',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 12,
  },
  instructionRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
    alignItems: 'flex-start',
  },
  bullet: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#262626',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  bulletText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '600',
  },
  instructionText: {
    flex: 1,
    fontSize: 13,
    color: '#5c5c5c',
    lineHeight: 20,
  },
  checkboxCard: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 16,
    borderWidth: 2,
    borderColor: '#d4d4d4',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkboxCardActive: {
    borderColor: '#262626',
    backgroundColor: '#f7f7f7',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#d4d4d4',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: '#262626',
    borderColor: '#262626',
  },
  checkboxText: {
    flex: 1,
    fontSize: 13,
    color: '#5c5c5c',
    lineHeight: 20,
  },
  checkboxTextActive: {
    color: '#1a1a1a',
    fontWeight: '500',
  },
  controlNote: {
    fontSize: 13,
    color: '#5c5c5c',
    marginBottom: 12,
    lineHeight: 18,
  },
  tripButton: {
    backgroundColor: '#ef4444',
    borderRadius: 6,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  untripButton: {
    backgroundColor: '#262626',
    borderRadius: 6,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  buttonDisabled: {
    backgroundColor: '#f0f0f0',
    borderWidth: 1,
    borderColor: '#d4d4d4',
  },
  buttonText: {
    color: '#ffffff',
    fontWeight: '600',
    fontSize: 15,
  },
  buttonTextDisabled: {
    color: '#a3a6a9',
  },
  warningCard: {
    backgroundColor: '#fff5f5',
    borderRadius: 6,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ef4444',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    color: '#ef4444',
    lineHeight: 18,
  },
});
