import React from 'react';
import { View, Text, StyleSheet, Dimensions, ScrollView } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { ParsedTransformerData } from '../types/TransformerData';

const screenWidth = Dimensions.get('window').width;
const CHART_WIDTH = screenWidth - 64;
const CHART_HEIGHT = 160;

interface Props {
  data: ParsedTransformerData[];
}

const chartConfig = {
  backgroundColor: '#ffffff',
  backgroundGradientFrom: '#ffffff',
  backgroundGradientTo: '#ffffff',
  decimalPlaces: 1,
  color: (opacity = 1) => `rgba(46, 50, 56, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(120, 125, 130, ${opacity})`,
  propsForBackgroundLines: {
    stroke: '#e8e8e8',
    strokeWidth: 1,
  },
  propsForLabels: {
    fontSize: 10,
  },
};

function buildLabels(count: number): string[] {
  return Array.from({ length: count }, (_, i) =>
    i === 0 ? '1' : i === Math.floor(count / 2) ? String(Math.floor(count / 2) + 1) : i === count - 1 ? String(count) : ''
  );
}

interface ChartCardProps {
  title: string;
  unit: string;
  values: number[];
  color?: string;
}

const ChartCard: React.FC<ChartCardProps> = ({ title, unit, values, color }) => {
  if (!values.length) return null;

  const labels = buildLabels(values.length);
  const cfg = {
    ...chartConfig,
    color: (opacity = 1) => color ? `${color.slice(0, -1)}, ${opacity})` : `rgba(46, 50, 56, ${opacity})`,
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.unit}>{unit}</Text>
      </View>
      <Text style={styles.subtitle}>Last {values.length} readings</Text>
      <LineChart
        data={{
          labels,
          datasets: [{ data: values }],
        }}
        width={CHART_WIDTH}
        height={CHART_HEIGHT}
        withDots={false}
        chartConfig={cfg}
        bezier
        style={{ borderRadius: 6, marginLeft: -10 }}
        formatYLabel={(val) => `${parseFloat(val).toFixed(1)}`}
      />
    </View>
  );
};

export const TrendChart: React.FC<Props> = ({ data }) => {
  if (!data.length) return null;

  const temps = data.map((d) => d.temp);
  const voltages = data.map((d) => d.voltage);
  const currents = data.map((d) => d.current);
  const powers = data.map((d) => d.voltage * d.current);

  return (
    <>
      <ChartCard
        title="Winding Temperature"
        unit="°C"
        values={temps}
        color="rgba(46, 50, 56,"
      />
      <ChartCard
        title="Voltage"
        unit="V"
        values={voltages}
        color="rgba(37, 99, 235,"
      />
      <ChartCard
        title="Current"
        unit="A"
        values={currents}
        color="rgba(22, 163, 74,"
      />
      <ChartCard
        title="Power"
        unit="W"
        values={powers}
        color="rgba(234, 88, 12,"
      />
    </>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 6,
    padding: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#d4d4d4',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  title: {
    color: '#1a1a1a',
    fontWeight: '600',
    fontSize: 14,
  },
  unit: {
    color: '#5c5c5c',
    fontSize: 12,
    fontWeight: '500',
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  subtitle: {
    color: '#a3a6a9',
    fontSize: 11,
    marginBottom: 8,
  },
});