import type { RuleDefinition } from "../types.js";

export const approvalUnknownSpenderRule: RuleDefinition = {
  id: "erc20-approval-unknown-spender",
  title: "ERC20 approval to unknown spender",
  severity: "high",
  evaluate(context) {
    const flagged = context.approvals.filter((approval) => approval.flagged);
    return {
      id: this.id,
      title: this.title,
      severity: this.severity,
      triggered: flagged.length > 0,
      confidence: flagged.length > 0 ? 0.86 : 0,
      reason: flagged.length > 0 ? "One or more large or unlimited ERC20 approvals point to unlabeled spenders." : "No large approval to an unlabeled spender was observed.",
      evidence: flagged.slice(0, 10).map((approval) => ({
        type: "approval",
        summary: `${approval.tokenAddress} -> ${approval.spender}`,
        data: approval
      })),
      limitations: ["Approval risk depends on token behavior and spender contract details."]
    };
  }
};
