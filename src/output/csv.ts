import type { EthSightReport } from "../types.js";

export function renderReportsCsv(reports: EthSightReport[]): string {
  const rows = [
    ["input", "address", "network", "chainId", "riskScore", "riskLevel", "walletType", "ethBalance", "triggeredSignals"].join(",")
  ];
  for (const report of reports) {
    rows.push([
      report.input,
      report.target.address,
      report.network.name,
      String(report.network.chainId),
      String(report.risk.score),
      report.risk.level,
      report.profile?.walletType ?? "unknown",
      report.profile?.ethBalance ?? "unknown",
      report.risk.triggeredReasons.join("; ")
    ].map(csvEscape).join(","));
  }
  return `${rows.join("\n")}\n`;
}

function csvEscape(value: string): string {
  if (!/[",\n]/.test(value)) return value;
  return `"${value.replace(/"/g, "\"\"")}"`;
}
