import type { RuleDefinition, TransactionSummary } from "../types.js";

export const rapidOutgoingActivityRule: RuleDefinition = {
  id: "rapid-outgoing-activity",
  title: "Rapid outgoing activity",
  severity: "medium",
  evaluate(context) {
    const outgoing = context.recentTransactions.filter((tx) => tx.direction === "out" && tx.timestamp);
    const burst = findBurst(outgoing, 60, 5);
    return {
      id: this.id,
      title: this.title,
      severity: this.severity,
      triggered: burst.length > 5,
      confidence: burst.length > 5 ? 0.75 : 0,
      reason: burst.length > 5 ? "More than five outgoing transactions were observed within one hour." : "No rapid outgoing burst was observed.",
      evidence: burst.map((tx) => ({ type: "transaction", summary: tx.hash, timestamp: tx.timestamp, data: tx })),
      limitations: ["Activity windows depend on indexed transaction history availability."]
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
