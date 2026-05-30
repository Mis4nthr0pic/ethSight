import { describe, expect, it } from "vitest";
import { ReportSchema } from "../../src/types.js";

describe("report schema", () => {
  it("validates minimal report shape", () => {
    const parsed = ReportSchema.parse({
      id: "00000000-0000-4000-8000-000000000000",
      tool: "ethSIGHT",
      version: "0.1.0",
      input: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
      network: { name: "mainnet", chainId: 1 },
      target: {
        input: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
        inputType: "address",
        address: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
        checksumAddress: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
        reverseConfirmed: false,
        limitations: []
      },
      risk: {
        score: 0,
        level: "unknown",
        triggeredReasons: [],
        ruleResults: [],
        limitations: []
      },
      approvals: [],
      counterpartyLabels: [],
      transactions: [],
      generatedAt: "2026-05-30T00:00:00.000Z",
      limitations: []
    });

    expect(parsed.tool).toBe("ethSIGHT");
  });
});
