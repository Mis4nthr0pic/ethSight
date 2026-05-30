import type { RuleDefinition } from "../types.js";

export const largeOutgoingTransferRule: RuleDefinition = {
  id: "large-outgoing-transfer",
  title: "Large outgoing transfer",
  severity: "medium",
  evaluate(context) {
    const balance = BigInt(context.profile?.ethBalanceWei ?? "0");
    const threshold = balance / 2n;
    const tx = context.recentTransactions.find((item) => item.direction === "out" && BigInt(item.valueWei || "0") > threshold && BigInt(item.valueWei || "0") > 0n);
    return {
      id: this.id,
      title: this.title,
      severity: this.severity,
      triggered: Boolean(tx),
      confidence: tx ? 0.72 : 0,
      reason: tx ? "An outgoing ETH transfer exceeded fifty percent of the current observed balance." : "No large outgoing transfer signal was observed.",
      evidence: tx ? [{ type: "transaction", summary: tx.hash, timestamp: tx.timestamp, data: tx }] : [],
      limitations: ["Current balance may differ from the historical balance at the time of transfer."]
    };
  }
};
