import { v4 as uuidv4 } from "uuid";
import type { Database } from "../db/schema.js";
import type { RiskAssessment, RuleContext, RuleDefinition, RuleResult } from "../types.js";

const severityWeights = {
  high: 30,
  medium: 15,
  low: 5
} as const;

export async function evaluateRisk(context: RuleContext, rules: RuleDefinition[], db?: Database, reportId?: string): Promise<RiskAssessment> {
  const results = await executeRules(context, rules);
  const score = Math.min(100, Math.round(results.reduce((sum, result) => {
    if (!result.triggered) return sum;
    return sum + severityWeights[result.severity] * result.confidence * timeDecay(result);
  }, 0)));
  const level = score >= 70 ? "high" : score >= 30 ? "medium" : score > 0 ? "low" : "unknown";
  const assessment: RiskAssessment = {
    score,
    level,
    triggeredReasons: results.filter((result) => result.triggered).map((result) => result.reason),
    ruleResults: results,
    limitations: [
      "Signals are heuristic and require manual verification.",
      "Absence of a triggered rule does not prove benign activity."
    ]
  };

  if (db && reportId) {
    await db.insertHeuristicRuns(reportId, results.map((result) => ({
      id: uuidv4(),
      ruleId: result.id,
      triggered: result.triggered,
      severity: result.severity,
      confidence: result.confidence,
      evidence: result.evidence
    })));
  }

  return assessment;
}

export async function executeRules(context: RuleContext, rules: RuleDefinition[]): Promise<RuleResult[]> {
  const pending = new Map(rules.map((rule) => [rule.id, rule]));
  const completed = new Set<string>();
  const results: RuleResult[] = [];

  while (pending.size > 0) {
    const ready = [...pending.values()].filter((rule) => (rule.dependencies ?? []).every((dep) => completed.has(dep)));
    if (ready.length === 0) {
      throw new Error("Rule dependency graph contains a cycle or missing dependency.");
    }
    const groupResults = await Promise.all(ready.map((rule) => Promise.resolve(rule.evaluate(context))));
    for (const rule of ready) {
      pending.delete(rule.id);
      completed.add(rule.id);
    }
    results.push(...groupResults);
  }

  return results;
}

function timeDecay(result: RuleResult): number {
  const timestamps = result.evidence.map((item) => item.timestamp).filter((value): value is string => Boolean(value));
  if (timestamps.length === 0) return 1;
  const newest = Math.max(...timestamps.map((value) => new Date(value).getTime()).filter(Number.isFinite));
  if (!Number.isFinite(newest)) return 1;
  const ageDays = (Date.now() - newest) / 86400000;
  return Math.max(0.25, Math.exp(-ageDays / 90));
}
