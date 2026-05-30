import pc from "picocolors";
import type { EthSightReport, SafeInfo, TransactionInspection } from "../types.js";
import { formatUsd, riskBar, truncateMiddle } from "../utils/format.js";

export function renderReportText(report: EthSightReport): string {
  const lines: string[] = [];
  lines.push("┌────────────────────────────────────────────────────────────┐");
  lines.push(`│ ethSIGHT v${report.version} ${pad("read-only heuristic report", 38)}│`);
  lines.push("└────────────────────────────────────────────────────────────┘");
  lines.push("");
  lines.push(pc.bold("Target"));
  lines.push(`  Address: ${report.target.address}`);
  lines.push(`  Network: ${report.network.name} (${report.network.chainId})`);
  lines.push(`  ENS: ${report.target.ensName ?? report.target.reverseName ?? "not confirmed"}`);
  lines.push(`  Wallet type: ${report.profile?.walletType ?? "unknown"}`);
  lines.push("");
  lines.push(pc.bold("Profile"));
  lines.push(`  Balance: ${report.profile?.ethBalance ?? "unknown"} ETH (${formatUsd(report.profile?.ethUsdValue)})`);
  lines.push(`  Nonce: ${report.profile?.nonce ?? "unknown"}`);
  lines.push(`  First tx: ${report.profile?.firstTransaction?.timestamp ?? "unknown"}`);
  lines.push(`  Last tx: ${report.profile?.lastTransaction?.timestamp ?? "unknown"}`);
  lines.push("");
  lines.push(pc.bold("Risk Assessment"));
  lines.push(`  Score: ${report.risk.score}/100 ${riskBar(report.risk.score)} ${report.risk.level}`);
  lines.push("  Triggered signals:");
  const triggered = report.risk.ruleResults.filter((rule) => rule.triggered);
  if (triggered.length === 0) {
    lines.push("    - None observed in available data.");
  } else {
    triggered.forEach((rule) => lines.push(`    - ${rule.title}: ${rule.reason} (confidence ${rule.confidence.toFixed(2)})`));
  }
  lines.push("");
  lines.push(pc.bold("Token Exposure"));
  lines.push(`  Token count: ${report.profile?.tokenCount ?? 0}`);
  report.profile?.topTokens.slice(0, 5).forEach((token) => {
    lines.push(`    - ${token.symbol ?? truncateMiddle(token.tokenAddress)} ${token.balanceFormatted ?? token.balanceRaw}`);
  });
  if ((report.approvals?.length ?? 0) > 0) {
    lines.push("");
    lines.push(pc.bold("Approvals Requiring Review"));
    report.approvals.filter((approval) => approval.flagged).slice(0, 10).forEach((approval) => {
      lines.push(`    - ${truncateMiddle(approval.tokenAddress)} spender ${truncateMiddle(approval.spender)}: ${approval.reason}`);
    });
  }
  if (report.safe) lines.push(...renderSafeLines(report.safe));
  lines.push("");
  lines.push(pc.bold("Links"));
  report.profile?.explorerLinks.forEach((link) => lines.push(`  ${link.label}: ${link.url}`));
  lines.push("");
  lines.push(pc.bold("Limitations"));
  [...report.limitations, ...report.risk.limitations, ...(report.profile?.limitations ?? [])].forEach((item) => lines.push(`  - ${item}`));
  return lines.join("\n");
}

export function renderTxText(tx: TransactionInspection): string {
  return [
    "┌────────────────────────────────────────────────────────────┐",
    `│ ethSIGHT transaction ${pad(truncateMiddle(tx.hash), 32)}│`,
    "└────────────────────────────────────────────────────────────┘",
    "",
    `From: ${tx.from}`,
    `To: ${tx.to ?? "contract creation"}`,
    `Value: ${tx.valueEth} ETH`,
    `Status: ${tx.status ? "success" : "failed"}`,
    `Block: ${tx.blockNumber} ${tx.blockTimestamp ?? ""}`,
    `Gas used: ${tx.gasUsed}`,
    `Method: ${tx.methodSelector ?? "none"} ${tx.methodName ?? "unknown"}`,
    `Logs: ${tx.logCount}`,
    `Token transfers: ${tx.tokenTransfers.length}`,
    `Explorer: ${tx.explorerLink}`,
    "",
    "Limitations:",
    ...tx.limitations.map((item) => `  - ${item}`)
  ].join("\n");
}

export function renderSafeText(info: SafeInfo): string {
  return [
    "┌────────────────────────────────────────────────────────────┐",
    `│ ethSIGHT Safe ${pad(info.isSafe ? "detected" : "not confirmed", 41)}│`,
    "└────────────────────────────────────────────────────────────┘",
    "",
    `Address: ${info.address}`,
    `Network: ${info.network}`,
    `Threshold: ${info.threshold ?? "unknown"}`,
    "Owners:",
    ...(info.owners.length ? info.owners.map((owner) => `  - ${owner}`) : ["  - unknown"]),
    `Recent multisig transactions: ${info.recentMultisigTransactions.length}`,
    `Recent token transfers: ${info.recentTokenTransfers.length}`,
    `Pending transactions: ${info.pendingTransactions.length}`,
    "",
    "Links:",
    ...info.links.map((link) => `  ${link.label}: ${link.url}`),
    "",
    "Limitations:",
    ...info.limitations.map((item) => `  - ${item}`)
  ].join("\n");
}

function renderSafeLines(info: SafeInfo): string[] {
  return [
    "",
    pc.bold("Safe"),
    `  Threshold: ${info.threshold ?? "unknown"}`,
    `  Owners: ${info.owners.length}`,
    `  Pending: ${info.pendingTransactions.length}`
  ];
}

function pad(value: string, width: number): string {
  return value.length >= width ? value.slice(0, width) : `${value}${" ".repeat(width - value.length)}`;
}
