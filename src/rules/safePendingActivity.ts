import type { RuleDefinition } from "../types.js";

export const safePendingActivityRule: RuleDefinition = {
  id: "safe-unusual-pending-activity",
  title: "Safe unusual pending activity",
  severity: "medium",
  evaluate(context) {
    const thresholdDays = 7;
    const pending = context.safeInfo?.pendingTransactions ?? [];
    const oldPending = pending.filter((tx) => {
      const submitted = findDate(tx);
      return submitted && (context.now.getTime() - submitted.getTime()) / 86400000 > thresholdDays;
    });
    return {
      id: this.id,
      title: this.title,
      severity: this.severity,
      triggered: oldPending.length > 0,
      confidence: oldPending.length > 0 ? 0.68 : 0,
      reason: oldPending.length > 0 ? "A Safe has pending transactions older than the review threshold." : "No old pending Safe activity was observed.",
      evidence: oldPending.slice(0, 10).map((tx) => ({ type: "safe-pending", summary: "Pending Safe transaction", timestamp: findDate(tx)?.toISOString(), data: tx })),
      limitations: ["Pending Safe transaction context requires review in the Safe interface."]
    };
  }
};

function findDate(value: Record<string, unknown>): Date | undefined {
  const raw = value.submissionDate ?? value.modified ?? value.executionDate;
  if (typeof raw !== "string") return undefined;
  const date = new Date(raw);
  return Number.isFinite(date.getTime()) ? date : undefined;
}
