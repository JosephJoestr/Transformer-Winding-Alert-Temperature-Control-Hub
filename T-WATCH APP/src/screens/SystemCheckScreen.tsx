import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { useSettings } from '../context/SettingsContext';
import { useTransformerHistory } from '../context/TransformerHistoryContext';
import { ParsedTransformerData } from '../types/TransformerData';

const screenWidth = Dimensions.get('window').width;
const CHART_WIDTH = screenWidth - 64;
const CHART_HEIGHT = 190;
const POWER_FACTOR = 0.9;
const WINDING_RESISTANCE_OHMS = 0.01;

interface MetricSnapshot {
  efficiency: number;
  totalLosses: number;
  copperLoss: number;
  coreLoss: number;
  voltageRegulation: number;
  loadPct: number;
  healthRisk: number;
  tempIndex: number;
  efficiencyIndex: number;
  loadIndex: number;
  voltageIndex: number;
  pIn: number;
  pOut: number;
  insulationHealthIndex: number;
  overloadImpactIndicator: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getEfficiencyColor(value: number) {
  if (value >= 90) return '#16a34a';
  if (value >= 75) return '#ca8a04';
  return '#dc2626';
}

function getRiskColor(score: number) {
  if (score <= 5) return '#16a34a';
  if (score <= 8) return '#ca8a04';
  return '#dc2626';
}

function getRiskLabel(score: number) {
  if (score <= 5) return 'NORMAL';
  if (score <= 8) return 'OBSERVE';
  return 'CRITICAL';
}

function getVerdict(score: number) {
  if (score <= 5) return 'GOOD';
  if (score <= 8) return 'BAD';
  return 'CRITICAL';
}

function buildLabels(rows: ParsedTransformerData[]) {
  const labels = rows.map((row, index) => {
    if (index !== 0 && index !== Math.floor((rows.length - 1) / 2) && index !== rows.length - 1) {
      return '';
    }
    return row.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  });

  return labels.length > 1 ? labels : ['', labels[0] ?? 'Now'];
}

function ensureChartValues(values: number[]) {
  if (values.length === 0) return [0, 0];
  if (values.length === 1) return [values[0], values[0]];
  return values;
}

function calculateSnapshot(
  reading: ParsedTransformerData,
  transformer: { inputVoltage: number; inputCurrent: number; ratedCurrent: number },
): MetricSnapshot {
  const inputPower = transformer.inputVoltage * transformer.inputCurrent * POWER_FACTOR;
  const outputPower = reading.voltage * reading.current * POWER_FACTOR;
  const efficiency = inputPower > 0 ? clamp((outputPower / inputPower) * 100, 0, 100) : 0;
  const totalLosses = Math.max(inputPower - outputPower, 0);
  const copperLoss = Math.min(Math.pow(reading.current, 2) * WINDING_RESISTANCE_OHMS, totalLosses);
  const coreLoss = Math.max(totalLosses - copperLoss, 0);
  const voltageRegulation = reading.voltage > 0
    ? ((transformer.inputVoltage - reading.voltage) / reading.voltage) * 100
    : 0;
  const loadPct = transformer.ratedCurrent > 0
    ? (reading.current / transformer.ratedCurrent) * 100
    : 0;

  const tempRisk = reading.temp <= 50 ? 1 : reading.temp <= 60 ? 6 : 9;
  const efficiencyRisk = efficiency >= 90 ? 1 : efficiency >= 75 ? 6 : 9;
  const loadRisk = loadPct <= 80 ? 1 : loadPct <= 100 ? 6 : 9;
  const voltageRisk = Math.abs(voltageRegulation) <= 5 ? 1 : Math.abs(voltageRegulation) <= 10 ? 6 : 9;
  const healthRisk = clamp((tempRisk + efficiencyRisk + loadRisk + voltageRisk) / 4, 1, 10);

  // Insulation Health Index (IHI):
  // Based on the IEEE thermal aging model (Arrhenius equation approximation).
  // Reference temperature = 98°C (class A insulation hotspot limit).
  // Each 6°C rise above reference halves insulation life (Montsinger rule).
  // IHI = 100% means insulation is at full health (cool operation).
  // IHI approaches 0% as operating temperature significantly exceeds the rated limit.
  const INSULATION_REF_TEMP = 98;
  const THERMAL_EXPONENT = (reading.temp - INSULATION_REF_TEMP) / 6;
  const agingFactor = Math.pow(2, THERMAL_EXPONENT); // >1 means faster aging
  const insulationHealthIndex = clamp(100 / agingFactor, 0, 100);

  // Overload Impact Indicator (OII):
  // Quantifies the cumulative stress imposed on the transformer from overloading.
  // Combines load severity (how much over rated) with efficiency degradation.
  // Score range: 0 (no stress) to 10 (extreme overload stress).
  const overloadExcess = Math.max(loadPct - 100, 0); // excess beyond 100%
  const overloadStress = clamp(overloadExcess / 10, 0, 5); // 0–5 from load excess
  const efficiencyStress = clamp((100 - efficiency) / 20, 0, 5); // 0–5 from efficiency drop
  const overloadImpactIndicator = clamp(overloadStress + efficiencyStress, 0, 10);

  return {
    efficiency,
    totalLosses,
    copperLoss,
    coreLoss,
    voltageRegulation,
    loadPct,
    healthRisk,
    tempIndex: 11 - tempRisk,
    efficiencyIndex: 11 - efficiencyRisk,
    loadIndex: 11 - loadRisk,
    voltageIndex: 11 - voltageRisk,
    pIn: inputPower,
    pOut: outputPower,
    insulationHealthIndex,
    overloadImpactIndicator,
  };
}

interface GaugeBarProps {
  label: string;
  value: number;
  max: number;
  unit: string;
  color: string;
  description: string;
}

const GaugeBar: React.FC<GaugeBarProps> = ({ label, value, max, unit, color, description }) => {
  const pct = max > 0 ? clamp((value / max) * 100, 0, 100) : 0;
  return (
    <View style={gaugeStyles.container}>
      <View style={gaugeStyles.header}>
        <Text style={gaugeStyles.label}>{label}</Text>
        <Text style={[gaugeStyles.value, { color }]}>
          {value.toFixed(2)} {unit}
        </Text>
      </View>
      <View style={gaugeStyles.track}>
        <View style={[gaugeStyles.fill, { width: `${pct}%`, backgroundColor: color }]} />
      </View>
      <Text style={gaugeStyles.description}>{description}</Text>
    </View>
  );
};

interface HealthBarProps {
  label: string;
  value: number;
  color: string;
}

const HealthBar: React.FC<HealthBarProps> = ({ label, value, color }) => (
  <View style={styles.healthBarItem}>
    <View style={styles.healthBarTrack}>
      <View style={[styles.healthBarFill, { height: `${clamp(value * 10, 0, 100)}%`, backgroundColor: color }]} />
    </View>
    <Text style={styles.healthBarValue}>{value.toFixed(0)}</Text>
    <Text style={styles.healthBarLabel}>{label}</Text>
  </View>
);

const gaugeStyles = StyleSheet.create({
  container: { marginBottom: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  label: { fontSize: 13, fontWeight: '600', color: '#1a1a1a' },
  value: { fontSize: 13, fontWeight: '700' },
  track: {
    height: 8,
    backgroundColor: '#e8e8e8',
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: { height: 8, borderRadius: 4 },
  description: { fontSize: 11, color: '#a3a6a9', marginTop: 4 },
});

export const SystemCheckScreen: React.FC = () => {
  const { settings } = useSettings();
  const { history } = useTransformerHistory();

  const latest = history[history.length - 1];

  const metrics = useMemo(() => {
    if (!latest) return null;
    const recent = history.slice(-12);
    const snapshots = recent.map((row) => calculateSnapshot(row, settings.transformer));
    const latestSnapshot = snapshots[snapshots.length - 1] ?? calculateSnapshot(latest, settings.transformer);

    return {
      latest: latestSnapshot,
      labels: buildLabels(recent),
      efficiency: ensureChartValues(snapshots.map((item) => item.efficiency)),
      copperLoss: ensureChartValues(snapshots.map((item) => item.copperLoss)),
      coreLoss: ensureChartValues(snapshots.map((item) => item.coreLoss)),
      voltageRegulation: ensureChartValues(snapshots.map((item) => Math.abs(item.voltageRegulation))),
      loadPct: ensureChartValues(snapshots.map((item) => item.loadPct)),
      insulationHealth: ensureChartValues(snapshots.map((item) => item.insulationHealthIndex)),
      overloadImpact: ensureChartValues(snapshots.map((item) => item.overloadImpactIndicator)),
      readingCount: recent.length,
    };
  }, [history, latest, settings.transformer]);

  if (!latest || !metrics) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No live data available.</Text>
        <Text style={styles.emptySubText}>Connect to HiveMQ and wait for readings.</Text>
      </View>
    );
  }

  const params = metrics.latest;
  const healthColor = getRiskColor(params.healthRisk);
  const efficiencyColor = getEfficiencyColor(params.efficiency);
  const voltageColor = Math.abs(params.voltageRegulation) <= 5
    ? '#16a34a'
    : Math.abs(params.voltageRegulation) <= 10
    ? '#ca8a04'
    : '#dc2626';
  const loadColor = params.loadPct <= 80 ? '#16a34a' : params.loadPct <= 100 ? '#ca8a04' : '#dc2626';
  const verdict = getVerdict(params.healthRisk);

  const recommendedActions = [
    params.healthRisk <= 5
      ? 'System is operating normally. Continue routine monitoring.'
      : params.healthRisk <= 8
      ? 'Observation required. Inspect load, cooling, and voltage stability.'
      : 'Critical condition. Trip protection may be required and hardware should be inspected immediately.',
    params.efficiency < 75 ? 'Efficiency is low. Check winding condition, loose terminals, and abnormal heating.' : null,
    params.loadPct > 100 ? 'Load exceeds rated current. Reduce connected load before restarting.' : null,
    Math.abs(params.voltageRegulation) > 10 ? 'Voltage regulation is high. Check input supply and transformer output terminals.' : null,
  ].filter((action): action is string => Boolean(action));

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.livePill}>
        <View style={styles.liveDot} />
        <Text style={styles.livePillText}>
          Live MQTT update: {latest.timestamp.toLocaleTimeString()} | Last {metrics.readingCount} readings
        </Text>
      </View>

      <View style={[styles.healthCard, { borderColor: healthColor }]}>
        <Text style={styles.healthTitle}>Transformer Health Score</Text>
        <View style={styles.healthScoreRow}>
          <Text style={[styles.healthScore, { color: healthColor }]}>
            {params.healthRisk.toFixed(1)}/10
          </Text>
          <View style={[styles.healthBadge, { backgroundColor: healthColor }]}>
            <Text style={styles.healthBadgeText}>{getRiskLabel(params.healthRisk)}</Text>
          </View>
        </View>
        <View style={styles.healthTrack}>
          <View style={[styles.healthFill, {
            width: `${params.healthRisk * 10}%`,
            backgroundColor: healthColor,
          }]} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>1. Efficiency</Text>
        <LineChart
          data={{
            labels: metrics.labels,
            datasets: [{ data: metrics.efficiency, color: () => efficiencyColor }],
          }}
          width={CHART_WIDTH}
          height={CHART_HEIGHT}
          yAxisSuffix="%"
          chartConfig={{
            backgroundColor: '#ffffff',
            backgroundGradientFrom: '#ffffff',
            backgroundGradientTo: '#ffffff',
            decimalPlaces: 1,
            color: () => efficiencyColor,
            labelColor: (opacity = 1) => `rgba(92, 92, 92, ${opacity})`,
            propsForBackgroundLines: { stroke: '#e8e8e8' },
            propsForLabels: { fontSize: 10 },
          }}
          bezier
          withDots
          style={styles.chart}
        />
        <View style={styles.metricFooter}>
          <Text style={styles.metricFooterLabel}>Current Efficiency</Text>
          <Text style={[styles.metricFooterValue, { color: efficiencyColor }]}>
            {params.efficiency.toFixed(2)}%
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>2. Total Losses</Text>
        <LineChart
          data={{
            labels: metrics.labels,
            datasets: [
              { data: metrics.coreLoss, color: () => '#2563eb' },
              { data: metrics.copperLoss, color: () => '#ea580c' },
            ],
            legend: ['Core', 'Copper'],
          }}
          width={CHART_WIDTH}
          height={CHART_HEIGHT}
          yAxisSuffix="W"
          chartConfig={{
            backgroundColor: '#ffffff',
            backgroundGradientFrom: '#ffffff',
            backgroundGradientTo: '#ffffff',
            decimalPlaces: 1,
            color: (opacity = 1) => `rgba(38, 38, 38, ${opacity})`,
            labelColor: (opacity = 1) => `rgba(92, 92, 92, ${opacity})`,
            propsForBackgroundLines: { stroke: '#e8e8e8' },
            propsForLabels: { fontSize: 10 },
          }}
          bezier
          withDots={false}
          style={styles.chart}
        />
        <View style={styles.totalLossBox}>
          <Text style={styles.totalLossLabel}>Total Loss</Text>
          <Text style={styles.totalLossValue}>{params.totalLosses.toFixed(2)} W</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>3. Voltage Regulation</Text>
        <LineChart
          data={{
            labels: metrics.labels,
            datasets: [{ data: metrics.voltageRegulation, color: () => voltageColor }],
          }}
          width={CHART_WIDTH}
          height={CHART_HEIGHT}
          yAxisSuffix="%"
          chartConfig={{
            backgroundColor: '#ffffff',
            backgroundGradientFrom: '#ffffff',
            backgroundGradientTo: '#ffffff',
            decimalPlaces: 1,
            color: () => voltageColor,
            labelColor: (opacity = 1) => `rgba(92, 92, 92, ${opacity})`,
            propsForBackgroundLines: { stroke: '#e8e8e8' },
            propsForLabels: { fontSize: 10 },
          }}
          bezier
          withDots
          style={styles.chart}
        />
        <GaugeBar
          label="Voltage Regulation"
          value={Math.abs(params.voltageRegulation)}
          max={20}
          unit="%"
          color={voltageColor}
          description=""
        />
        <View style={styles.statFooterRow}>
          <View style={styles.statFooterItem}>
            <Text style={styles.statFooterLabel} numberOfLines={1}>V-In</Text>
            <Text style={styles.statFooterValue}>{settings.transformer.inputVoltage} V</Text>
          </View>
          <View style={styles.statFooterDivider} />
          <View style={styles.statFooterItem}>
            <Text style={styles.statFooterLabel} numberOfLines={1}>V-Out</Text>
            <Text style={[styles.statFooterValue, { color: voltageColor }]}>{latest.voltage.toFixed(1)} V</Text>
          </View>
          <View style={styles.statFooterDivider} />
          <View style={styles.statFooterItem}>
            <Text style={styles.statFooterLabel} numberOfLines={1}>VReg</Text>
            <Text style={[styles.statFooterValue, { color: voltageColor }]}>{Math.abs(params.voltageRegulation).toFixed(2)}%</Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>4. Load Percentage</Text>
        <LineChart
          data={{
            labels: metrics.labels,
            datasets: [{ data: metrics.loadPct, color: () => loadColor }],
          }}
          width={CHART_WIDTH}
          height={CHART_HEIGHT}
          yAxisSuffix="%"
          chartConfig={{
            backgroundColor: '#ffffff',
            backgroundGradientFrom: '#ffffff',
            backgroundGradientTo: '#ffffff',
            decimalPlaces: 1,
            color: () => loadColor,
            labelColor: (opacity = 1) => `rgba(92, 92, 92, ${opacity})`,
            propsForBackgroundLines: { stroke: '#e8e8e8' },
            propsForLabels: { fontSize: 10 },
          }}
          bezier
          withDots
          style={styles.chart}
        />
        <GaugeBar
          label="Load Percentage"
          value={params.loadPct}
          max={100}
          unit="%"
          color={loadColor}
          description=""
        />
        <View style={styles.statFooterRow}>
          <View style={styles.statFooterItem}>
            <Text style={styles.statFooterLabel} numberOfLines={1}>I-Out</Text>
            <Text style={[styles.statFooterValue, { color: loadColor }]}>{latest.current.toFixed(2)} A</Text>
          </View>
          <View style={styles.statFooterDivider} />
          <View style={styles.statFooterItem}>
            <Text style={styles.statFooterLabel} numberOfLines={1}>I-Rated</Text>
            <Text style={styles.statFooterValue}>{settings.transformer.ratedCurrent} A</Text>
          </View>
          <View style={styles.statFooterDivider} />
          <View style={styles.statFooterItem}>
            <Text style={styles.statFooterLabel} numberOfLines={1}>Load</Text>
            <Text style={[styles.statFooterValue, { color: loadColor }]}>{params.loadPct.toFixed(1)}%</Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>5. Health Index</Text>
        <View style={styles.healthBars}>
          <HealthBar label="Temp" value={params.tempIndex} color="#16a34a" />
          <HealthBar label="Efficiency" value={params.efficiencyIndex} color="#2563eb" />
          <HealthBar label="Load" value={params.loadIndex} color="#ca8a04" />
          <HealthBar label="VReg" value={params.voltageIndex} color="#dc2626" />
        </View>
        <View style={[styles.verdictBox, { borderColor: healthColor }]}>
          <Text style={styles.verdictLabel}>Final Verdict</Text>
          <Text style={[styles.verdictValue, { color: healthColor }]}>{verdict}</Text>
        </View>
      </View>

      {/* ── 6. Insulation Health Index ── */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>6. Insulation Health Index</Text>
        <LineChart
          data={{
            labels: metrics.labels,
            datasets: [{
              data: metrics.insulationHealth,
              color: () => {
                const v = params.insulationHealthIndex;
                return v >= 70 ? '#16a34a' : v >= 40 ? '#ca8a04' : '#dc2626';
              },
            }],
          }}
          width={CHART_WIDTH}
          height={CHART_HEIGHT}
          yAxisSuffix="%"
          chartConfig={{
            backgroundColor: '#ffffff',
            backgroundGradientFrom: '#ffffff',
            backgroundGradientTo: '#ffffff',
            decimalPlaces: 1,
            color: () => {
              const v = params.insulationHealthIndex;
              return v >= 70 ? '#16a34a' : v >= 40 ? '#ca8a04' : '#dc2626';
            },
            labelColor: (opacity = 1) => `rgba(92, 92, 92, ${opacity})`,
            propsForBackgroundLines: { stroke: '#e8e8e8' },
            propsForLabels: { fontSize: 10 },
          }}
          bezier
          withDots
          style={styles.chart}
        />
        <GaugeBar
          label="Insulation Health Index"
          value={params.insulationHealthIndex}
          max={100}
          unit="%"
          color={
            params.insulationHealthIndex >= 70
              ? '#16a34a'
              : params.insulationHealthIndex >= 40
              ? '#ca8a04'
              : '#dc2626'
          }
          description=""
        />
        <View style={styles.ihiInfoBox}>
          <Text style={styles.ihiInfoTitle}>Insulation Class Reference</Text>
          <View style={styles.ihiPillRow}>
            {[
              { range: '≥ 70%', status: 'Healthy', color: '#16a34a', bg: '#f0fdf4' },
              { range: '40–69%', status: 'Degrading', color: '#ca8a04', bg: '#fffbeb' },
              { range: '< 40%', status: 'Critical', color: '#dc2626', bg: '#fef2f2' },
            ].map((row, i) => (
              <View key={i} style={[styles.ihiPill, { backgroundColor: row.bg, borderColor: row.color }]}>
                <Text style={[styles.ihiPillRange, { color: row.color }]} numberOfLines={1} adjustsFontSizeToFit>{row.range}</Text>
                <Text style={[styles.ihiPillStatus, { color: row.color }]} numberOfLines={1} adjustsFontSizeToFit>{row.status}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* ── 7. Overload Impact Indicator ── */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>7. Overload Impact Indicator</Text>
        <LineChart
          data={{
            labels: metrics.labels,
            datasets: [{
              data: metrics.overloadImpact,
              color: () => {
                const v = params.overloadImpactIndicator;
                return v <= 3 ? '#16a34a' : v <= 6 ? '#ca8a04' : '#dc2626';
              },
            }],
          }}
          width={CHART_WIDTH}
          height={CHART_HEIGHT}
          chartConfig={{
            backgroundColor: '#ffffff',
            backgroundGradientFrom: '#ffffff',
            backgroundGradientTo: '#ffffff',
            decimalPlaces: 2,
            color: () => {
              const v = params.overloadImpactIndicator;
              return v <= 3 ? '#16a34a' : v <= 6 ? '#ca8a04' : '#dc2626';
            },
            labelColor: (opacity = 1) => `rgba(92, 92, 92, ${opacity})`,
            propsForBackgroundLines: { stroke: '#e8e8e8' },
            propsForLabels: { fontSize: 10 },
          }}
          bezier
          withDots
          style={styles.chart}
        />
        <GaugeBar
          label="Overload Impact Indicator"
          value={params.overloadImpactIndicator}
          max={10}
          unit="/ 10"
          color={
            params.overloadImpactIndicator <= 3
              ? '#16a34a'
              : params.overloadImpactIndicator <= 6
              ? '#ca8a04'
              : '#dc2626'
          }
          description=""
        />
        <View style={styles.oiiBreakdown}>
          <Text style={styles.oiiBreakdownTitle}>Stress Breakdown</Text>
          <View style={styles.oiiBreakdownRow}>
            <Text style={styles.oiiBreakdownLabel}>Load Stress</Text>
            <Text style={styles.oiiBreakdownValue}>
              {clamp(Math.max(params.loadPct - 100, 0) / 10, 0, 5).toFixed(2)} / 5
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.oiiBreakdownRow}>
            <Text style={styles.oiiBreakdownLabel}>Efficiency Stress</Text>
            <Text style={styles.oiiBreakdownValue}>
              {clamp((100 - params.efficiency) / 20, 0, 5).toFixed(2)} / 5
            </Text>
          </View>
          <View style={styles.rowDivider} />
          <View style={styles.oiiBreakdownRow}>
            <Text style={styles.oiiBreakdownLabel}>Combined Score</Text>
            <Text style={[styles.oiiBreakdownValue, {
              color: params.overloadImpactIndicator <= 3
                ? '#16a34a'
                : params.overloadImpactIndicator <= 6
                ? '#ca8a04'
                : '#dc2626',
            }]}>
              {params.overloadImpactIndicator.toFixed(2)} / 10
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Recommended Actions</Text>
        {recommendedActions.map((action, index) => (
          <View key={index} style={styles.actionRow}>
            <View style={[styles.actionDot, { backgroundColor: index === 0 ? healthColor : '#6d7278' }]} />
            <Text style={styles.actionText}>{action}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Live Readings Summary</Text>
        {[
          { label: 'Temperature', value: `${latest.temp.toFixed(1)} deg C` },
          { label: 'Output Voltage', value: `${latest.voltage.toFixed(1)} V` },
          { label: 'Output Current', value: `${latest.current.toFixed(2)} A` },
          { label: 'Input Voltage', value: `${settings.transformer.inputVoltage} V` },
          { label: 'Input Current', value: `${settings.transformer.inputCurrent} A` },
          { label: 'Status', value: latest.status },
        ].map((item, i) => (
          <View key={i}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{item.label}</Text>
              <Text style={styles.summaryValue}>{item.value}</Text>
            </View>
            {i < 5 && <View style={styles.rowDivider} />}
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7f7f7' },
  content: { padding: 16, gap: 12 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyText: { fontSize: 16, fontWeight: '600', color: '#1a1a1a' },
  emptySubText: { fontSize: 13, color: '#5c5c5c', marginTop: 8 },
  livePill: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#d4d4d4',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#16a34a' },
  livePillText: { flex: 1, fontSize: 12, color: '#5c5c5c' },
  healthCard: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 16,
    borderWidth: 2,
  },
  healthTitle: { fontSize: 14, fontWeight: '600', color: '#1a1a1a', marginBottom: 8 },
  healthScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  healthScore: { fontSize: 36, fontWeight: '700' },
  healthBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  healthBadgeText: { color: '#ffffff', fontWeight: '600', fontSize: 12 },
  healthTrack: {
    height: 10,
    backgroundColor: '#e8e8e8',
    borderRadius: 5,
    overflow: 'hidden',
  },
  healthFill: { height: 10, borderRadius: 5 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 16,
    borderWidth: 1,
    borderColor: '#d4d4d4',
  },
  sectionTitle: { fontSize: 15, fontWeight: '600', color: '#1a1a1a', marginBottom: 12 },
  chart: { borderRadius: 6, marginLeft: -10 },
  metricFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
  },
  metricFooterLabel: { fontSize: 12, color: '#5c5c5c' },
  metricFooterValue: { fontSize: 16, fontWeight: '700' },
  totalLossBox: {
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  totalLossLabel: { fontSize: 12, color: '#5c5c5c' },
  totalLossValue: { fontSize: 20, fontWeight: '700', color: '#1a1a1a', marginTop: 2 },
  healthBars: {
    height: 190,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    paddingTop: 8,
  },
  healthBarItem: { alignItems: 'center', flex: 1 },
  healthBarTrack: {
    width: 28,
    height: 130,
    borderRadius: 6,
    backgroundColor: '#f0f0f0',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  healthBarFill: { width: 28, borderRadius: 6 },
  healthBarValue: { fontSize: 11, color: '#1a1a1a', fontWeight: '600', marginTop: 6 },
  healthBarLabel: { fontSize: 11, color: '#5c5c5c', marginTop: 2 },
  verdictBox: {
    borderWidth: 1,
    borderRadius: 6,
    padding: 12,
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  verdictLabel: { fontSize: 12, color: '#5c5c5c' },
  verdictValue: { fontSize: 16, fontWeight: '700' },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  actionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  actionText: { flex: 1, fontSize: 13, color: '#5c5c5c', lineHeight: 19 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  summaryLabel: { fontSize: 13, color: '#5c5c5c' },
  summaryValue: { fontSize: 13, fontWeight: '600', color: '#1a1a1a' },
  rowDivider: { height: 1, backgroundColor: '#f0f0f0' },
  // Insulation Health Index styles
  ihiInfoBox: {
    marginTop: 12,
    backgroundColor: '#f9f9f9',
    borderRadius: 6,
    padding: 12,
    borderWidth: 1,
    borderColor: '#ececec',
  },
  ihiInfoTitle: { fontSize: 11, fontWeight: '600', color: '#5c5c5c', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  ihiPillRow: { flexDirection: 'row', gap: 8 },
  ihiPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 4,
  },
  ihiPillRange: { fontSize: 12, fontWeight: '700' },
  ihiPillStatus: { fontSize: 11, fontWeight: '500', textAlign: 'center' },
  // Overload Impact Indicator styles
  oiiBreakdown: {
    marginTop: 12,
    backgroundColor: '#f9f9f9',
    borderRadius: 6,
    padding: 12,
    borderWidth: 1,
    borderColor: '#ececec',
  },
  oiiBreakdownTitle: { fontSize: 11, fontWeight: '600', color: '#5c5c5c', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  oiiBreakdownRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  oiiBreakdownLabel: { fontSize: 12, color: '#5c5c5c' },
  oiiBreakdownValue: { fontSize: 13, fontWeight: '600', color: '#1a1a1a' },
  // Stat footer styles (Voltage Regulation + Load Percentage)
  statFooterRow: {
    flexDirection: 'row',
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
    paddingTop: 12,
  },
  statFooterItem: { flex: 1, alignItems: 'center', gap: 4 },
  statFooterLabel: { fontSize: 11, color: '#a3a6a9' },
  statFooterValue: { fontSize: 15, fontWeight: '700', color: '#1a1a1a' },
  statFooterDivider: { width: 1, backgroundColor: '#e8e8e8', marginVertical: 4 },
});
