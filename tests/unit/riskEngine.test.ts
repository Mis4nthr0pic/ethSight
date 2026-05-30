import { describe, expect, it } from "vitest";
import { evaluateRisk } from "../../src/core/riskEngine.js";
import type { RuleContext, RuleDefinition } from "../../src/types.js";
import { DEFAULT_CONFIG } from "../../src/config.js";

const context: RuleContext = {
  config: DEFAULT_CONFIG,
  target: {
    input: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
    inputType: "address",
    address: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
    checksumAddress: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
    reverseConfirmed: false,
    limitations: []
  },
  labels: [],
  riskyAddresses: [],
  recentTransactions: [],
  approvals: [],
  now: new Date("2026-05-30T00:00:00.000Z")
};

describe("risk engine", () => {
  it("weights triggered rules by severity and confidence", async () => {
    const rules: RuleDefinition[] = [
      {
        id: "high",
        title: "High",
        severity: "high",
        evaluate: () => ({
          id: "high",
          title: "High",
          severity: "high",
          triggered: true,
          confidence: 1,
          reason: "High signal",
          evidence: [],
          limitations: []
        })
      },
      {
        id: "medium",
        title: "Medium",
        severity: "medium",
        evaluate: () => ({
          id: "medium",
          title: "Medium",
          severity: "medium",
          triggered: true,
          confidence: 0.5,
          reason: "Medium signal",
          evidence: [],
          limitations: []
        })
      }
    ];

    const result = await evaluateRisk(context, rules);
    expect(result.score).toBe(38);
    expect(result.level).toBe("medium");
    expect(result.triggeredReasons).toEqual(["High signal", "Medium signal"]);
  });

  it("caps risk score at 100", async () => {
    const rules: RuleDefinition[] = Array.from({ length: 10 }, (_, index) => ({
      id: `rule-${index}`,
      title: `Rule ${index}`,
      severity: "high" as const,
      evaluate: () => ({
        id: `rule-${index}`,
        title: `Rule ${index}`,
        severity: "high" as const,
        triggered: true,
        confidence: 1,
        reason: `Signal ${index}`,
        evidence: [],
        limitations: []
      })
    }));

    const result = await evaluateRisk(context, rules);
    expect(result.score).toBe(100);
    expect(result.level).toBe("high");
  });
});
