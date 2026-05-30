import { describe, expect, it } from "vitest";
import { renderHtml, renderJson, renderReportText, renderReportsCsv } from "../../src/output/index.js";
import type { EthSightReport } from "../../src/types.js";

const report: EthSightReport = {
  id: "00000000-0000-4000-8000-000000000000",
  tool: "ethSIGHT",
  version: "0.1.0",
  input: "vitalik.eth",
  network: { name: "mainnet", chainId: 1 },
  target: {
    input: "vitalik.eth",
    inputType: "ens",
    address: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
    checksumAddress: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
    ensName: "vitalik.eth",
    reverseConfirmed: true,
    limitations: []
  },
  profile: {
    address: "0x00000000219ab540356cBB839Cbe05303d7705Fa",
    ensName: "vitalik.eth",
    walletType: "eoa",
    ethBalanceWei: "1",
    ethBalance: "0.000000000000000001",
    nonce: 1,
    tokenCount: 0,
    topTokens: [],
    explorerLinks: [{ label: "Explorer", url: "https://etherscan.io/address/0x00000000219ab540356cBB839Cbe05303d7705Fa" }],
    limitations: []
  },
  risk: {
    score: 0,
    level: "unknown",
    triggeredReasons: [],
    ruleResults: [],
    limitations: ["Signals are heuristic."]
  },
  approvals: [],
  counterpartyLabels: [],
  transactions: [],
  generatedAt: "2026-05-30T00:00:00.000Z",
  limitations: ["Manual verification required."]
};

describe("renderers", () => {
  it("renders JSON", () => {
    expect(JSON.parse(renderJson(report)).tool).toBe("ethSIGHT");
  });

  it("renders CSV", () => {
    expect(renderReportsCsv([report])).toContain("vitalik.eth");
  });

  it("renders terminal text with uncertainty", () => {
    expect(renderReportText(report)).toContain("Manual verification required.");
  });

  it("renders self-contained HTML", () => {
    expect(renderHtml(report)).toContain("<!doctype html>");
  });
});
