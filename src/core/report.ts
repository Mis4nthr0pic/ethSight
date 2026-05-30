import { v4 as uuidv4 } from "uuid";
import type { Database } from "../db/schema.js";
import { labelsForAddresses, loadRiskyAddresses } from "../db/labels.js";
import { defaultRules } from "../rules/index.js";
import type { EthSightConfig, EthSightReport } from "../types.js";
import { nowIso } from "../utils/time.js";
import { auditApprovals } from "./approvals.js";
import { resolveTarget } from "./ens.js";
import type { ProviderPool } from "./providerPool.js";
import { evaluateRisk } from "./riskEngine.js";
import { inspectSafe } from "./safe.js";
import { profileWallet } from "./walletProfiler.js";

export async function analyzeTarget(input: string, deps: {
  config: EthSightConfig;
  db: Database;
  providerPool: ProviderPool;
}): Promise<EthSightReport> {
  const target = await resolveTarget(input, deps);
  const [{ profile, recentTransactions }, approvals, safeInfo] = await Promise.all([
    profileWallet(target, deps),
    auditApprovals(target.address, deps),
    inspectSafe(target.address, deps).catch(() => undefined)
  ]);

  const counterparties = [...new Set(recentTransactions.flatMap((tx) => [tx.from, tx.to]).filter((value): value is string => Boolean(value)))];
  const labels = await labelsForAddresses(deps.db, counterparties);
  const riskyAddresses = loadRiskyAddresses();
  const reportId = uuidv4();
  const risk = await evaluateRisk({
    config: deps.config,
    target,
    profile,
    labels,
    riskyAddresses,
    recentTransactions,
    approvals,
    safeInfo,
    now: new Date()
  }, defaultRules, deps.db, reportId);

  const report: EthSightReport = {
    id: reportId,
    tool: "ethSIGHT",
    version: "0.1.0",
    input,
    network: {
      name: deps.config.networkName,
      chainId: deps.config.chainId
    },
    target,
    profile,
    risk,
    approvals,
    safe: safeInfo?.isSafe ? safeInfo : undefined,
    counterpartyLabels: labels,
    transactions: recentTransactions,
    generatedAt: nowIso(),
    limitations: [
      "This report is heuristic and non-accusatory.",
      "Manual verification against on-chain sources is required.",
      "Data can be incomplete when RPC, explorer, Safe, or price APIs are unavailable."
    ]
  };

  await deps.db.insertReport({
    id: report.id,
    subjectAddress: target.address,
    chainId: deps.config.chainId,
    inputText: input,
    reportJson: report,
    riskScore: risk.score,
    riskLevel: risk.level
  });

  return report;
}
