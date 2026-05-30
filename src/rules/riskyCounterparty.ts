import type { RuleDefinition } from "../types.js";

export const riskyCounterpartyRule: RuleDefinition = {
  id: "known-risky-counterparty",
  title: "Interaction with known risky addresses",
  severity: "high",
  evaluate(context) {
    const risky = new Set(context.riskyAddresses.map((address) => address.toLowerCase()));
    const labelRisk = new Set(context.labels.filter((label) => label.riskLevel === "high").map((label) => label.address.toLowerCase()));
    const txs = context.recentTransactions.filter((tx) =>
      (tx.from && (risky.has(tx.from.toLowerCase()) || labelRisk.has(tx.from.toLowerCase()))) ||
      (tx.to && (risky.has(tx.to.toLowerCase()) || labelRisk.has(tx.to.toLowerCase())))
    );
    return {
      id: this.id,
      title: this.title,
      severity: this.severity,
      triggered: txs.length > 0,
      confidence: txs.length > 0 ? 0.82 : 0,
      reason: txs.length > 0 ? "A counterparty appears in a local high-risk reference list and requires manual verification." : "No locally listed high-risk counterparty was observed.",
      evidence: txs.slice(0, 10).map((tx) => ({ type: "transaction", summary: tx.hash, timestamp: tx.timestamp, data: tx })),
      limitations: ["Local lists can be incomplete or stale and must not be treated as proof of wrongdoing."]
    };
  }
};
