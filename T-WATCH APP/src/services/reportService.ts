import { ParsedTransformerData } from '../types/TransformerData';

export interface ReportRow {
  timestamp: string;
  temp: string;
  efficiency: string;
  copperLoss: string;
  voltageReg: string;
  loadPct: string;
  healthScore: string;
}

export interface SystemParams {
  inputVoltage: number;
  inputCurrent: number;
  ratedCurrent: number;
}

export function buildReportRows(data: ParsedTransformerData[], systemParams: SystemParams): ReportRow[] {
  return data.slice(0, 50).map((d) => {
    const pf = 0.9;
    const pIn = systemParams.inputVoltage * systemParams.inputCurrent * pf;
    const pOut = d.voltage * d.current * pf;
    const efficiency = pIn > 0 ? (pOut / pIn) * 100 : 0;
    const copperLoss = d.current * d.current * 0.01;
    const vNoLoad = systemParams.inputVoltage;
    const voltageReg = d.voltage > 0 ? ((vNoLoad - d.voltage) / d.voltage) * 100 : 0;
    const loadPct = systemParams.ratedCurrent > 0 ? (d.current / systemParams.ratedCurrent) * 100 : 0;
    const tempScore = d.temp < 50 ? 100 : d.temp < 60 ? 80 : 50;
    const effScore = efficiency > 90 ? 100 : efficiency > 75 ? 80 : 50;
    const loadScore = loadPct < 80 ? 100 : loadPct < 100 ? 75 : 40;
    const vregScore = Math.abs(voltageReg) < 5 ? 100 : Math.abs(voltageReg) < 10 ? 75 : 40;
    const healthScore = (tempScore + effScore + loadScore + vregScore) / 4;

    return {
      timestamp: d.timestamp.toLocaleString(),
      temp: d.temp.toFixed(2),
      efficiency: efficiency.toFixed(2),
      copperLoss: copperLoss.toFixed(2),
      voltageReg: voltageReg.toFixed(2),
      loadPct: loadPct.toFixed(2),
      healthScore: healthScore.toFixed(1),
    };
  });
}

export function buildHtmlReport(
  period: 'daily' | 'weekly' | 'monthly',
  rows: ReportRow[],
  systemParams: SystemParams
): string {
  const header = `T-WATCH Report - ${period.toUpperCase()}`;
  const rowsHtml = rows.map((r) => `
    <tr>
      <td>${r.timestamp}</td>
      <td>${r.temp}</td>
      <td>${r.efficiency}</td>
      <td>${r.copperLoss}</td>
      <td>${r.voltageReg}</td>
      <td>${r.loadPct}</td>
      <td>${r.healthScore}</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${header}</title>
    <style>
      body { font-family: Inter, Arial, sans-serif; padding: 16px; background: #f7f7f7; color: #1a1a1a; }
      h2 { color: #1a1a1a; }
      h3 { color: #5c5c5c; margin-top: 24px; }
      table { border-collapse: collapse; width: 100%; background: #ffffff; border-radius: 6px; margin-top: 12px; }
      th, td { border: 1px solid #d4d4d4; padding: 8px 10px; font-size: 11px; }
      th { background-color: #262626; color: #f7f7f7; }
      tr:nth-child(even) { background-color: #f0f0f0; }
      .params { background: #ffffff; border: 1px solid #d4d4d4; border-radius: 6px; padding: 12px; margin-bottom: 16px; }
      .params p { margin: 4px 0; font-size: 12px; }
    </style>
  </head>
  <body>
    <h2>${header}</h2>
    <div class="params">
      <h3>Transformer Parameters</h3>
      <p>Input Voltage: ${systemParams.inputVoltage} V</p>
      <p>Input Current: ${systemParams.inputCurrent} A</p>
      <p>Rated Current: ${systemParams.ratedCurrent} A</p>
    </div>
    <h3>Readings Log</h3>
    <table>
      <thead>
        <tr>
          <th>Timestamp</th>
          <th>Temp (°C)</th>
          <th>Efficiency (%)</th>
          <th>Copper Loss (W)</th>
          <th>Voltage Reg (%)</th>
          <th>Load (%)</th>
          <th>Health Score</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </body>
</html>`;
}