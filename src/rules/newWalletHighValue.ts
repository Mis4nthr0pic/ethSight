import type { RuleDefinition } from "../types.js";
import { parseEthToWei } from "../utils/format.js";

export const newWalletHighValueRule: RuleDefinition = {
  id: "new-wallet-high-value-activity",
  title: "New wallet with high value activity",
  severity: "medium",
  evaluate(context) {
    const first = context.profile?.firstTransaction?.timestamp;
    const ageDays = first ? (context.now.getTime() - new Date(first).getTime()) / 86400000 : undefined;
    const total = context.recentTransactions.reduce((sum, tx) => sum + BigInt(tx.valueWei || "0"), 0n);
    const triggered = ageDays !== undefined && ageDays < 30 && total > parseEthToWei("10");
    return {
      id: this.id,
      title: this.title,
      severity: this.severity,
      triggered,
      confidence: triggered ? 0.7 : 0,
      reason: triggered ? "The account appears newer than thirty days and has more than ten ETH worth of observed activity." : "No new-wallet high-value signal was observed.",
      evidence: triggered ? [{ type: "profile", summary: `ageDays=${ageDays?.toFixed(1)} totalWei=${total}`, timestamp: first, data: { ageDays, totalWei: total.toString() } }] : [],
      limitations: ["Wallet age is approximated from indexed transaction history, not account creation metadata."]
    };
  }
};
