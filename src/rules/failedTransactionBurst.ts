import type { RuleDefinition, TransactionSummary } from "../types.js";

export const failedTransactionBurstRule: RuleDefinition = {
  id: "failed-transaction-burst",
  title: "Failed transaction burst",
  severity: "low",
  evaluate(context) {
    const failed = context.recentTransactions.filter((tx) => tx.status === false && tx.timestamp);
    const burst = findBurst(failed, 10, 3);
    return {
      id: this.id,
      title: this.title,
      severity: this.severity,
      triggered: burst.length > 3,
      confidence: burst.length > 3 ? 0.65 : 0,
      reason: burst.length > 3 ? "More than three failed transactions were observed within ten minutes." : "No failed transaction burst was observed.",
      evidence: burst.map((tx) => ({ type: "transaction", summary: tx.hash, timestamp: tx.timestamp, data: tx })),
      limitations: ["Failed transaction meaning depends on contract context and user intent."]
    };
  }
};

function findBurst(txs: TransactionSummary[], minutes: number, minCount: number): TransactionSummary[] {
  const sorted = [...txs].sort((a, b) => new Date(a.timestamp ?? 0).getTime() - new Date(b.timestamp ?? 0).getTime());
  for (let i = 0; i < sorted.length; i += 1) {
    const start = new Date(sorted[i].timestamp ?? 0).getTime();
    const burst = sorted.filter((tx) => {
      const time = new Date(tx.timestamp ?? 0).getTime();
      return time >= start && time <= start + minutes * 60000;
    });
    if (burst.length > minCount) return burst;
  }
  return [];
}
