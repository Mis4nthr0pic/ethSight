import { z } from "zod";

export const RiskLevelSchema = z.enum(["low", "medium", "high", "unknown"]);
export type RiskLevel = z.infer<typeof RiskLevelSchema>;

export const SeveritySchema = z.enum(["low", "medium", "high"]);
export type Severity = z.infer<typeof SeveritySchema>;

export const AiProviderSchema = z.enum(["none", "openai", "anthropic"]);
export type AiProvider = z.infer<typeof AiProviderSchema>;

export const ConfigSchema = z.object({
  primaryRpcUrl: z.string().url().optional(),
  fallbackRpcUrls: z.array(z.string().url()).default([]),
  networkName: z.string().default("mainnet"),
  chainId: z.number().int().positive().default(1),
  databaseUrl: z.string().optional(),
  sqlitePath: z.string().optional(),
  cacheTtlSeconds: z.number().int().positive().default(3600),
  aiProvider: AiProviderSchema.default("none"),
  aiModel: z.string().optional(),
  maxTraceDepth: z.number().int().min(0).max(5).default(2),
  rateLimitRps: z.number().positive().default(10),
  etherscanApiKey: z.string().optional(),
  coinGeckoApiKey: z.string().optional(),
  debug: z.boolean().default(false),
  noCache: z.boolean().default(false),
  outputFormat: z.enum(["text", "json", "csv", "html"]).default("text"),
  outputFile: z.string().optional()
});
export type EthSightConfig = z.infer<typeof ConfigSchema>;

export const ResolvedTargetSchema = z.object({
  input: z.string(),
  inputType: z.enum(["address", "ens"]),
  address: z.string(),
  checksumAddress: z.string(),
  ensName: z.string().optional(),
  reverseName: z.string().optional(),
  reverseConfirmed: z.boolean().default(false),
  limitations: z.array(z.string()).default([])
});
export type ResolvedTarget = z.infer<typeof ResolvedTargetSchema>;

export const AddressLabelSchema = z.object({
  address: z.string(),
  labels: z.array(z.string()).default([]),
  source: z.string(),
  riskLevel: RiskLevelSchema.default("unknown"),
  metadata: z.record(z.unknown()).default({}),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional()
});
export type AddressLabel = z.infer<typeof AddressLabelSchema>;

export const TokenHoldingSchema = z.object({
  tokenAddress: z.string(),
  symbol: z.string().optional(),
  name: z.string().optional(),
  balanceRaw: z.string(),
  balanceFormatted: z.string().optional(),
  usdValue: z.number().optional()
});
export type TokenHolding = z.infer<typeof TokenHoldingSchema>;

export const WalletProfileSchema = z.object({
  address: z.string(),
  ensName: z.string().optional(),
  reverseName: z.string().optional(),
  walletType: z.enum(["eoa", "contract", "unknown"]),
  ethBalanceWei: z.string(),
  ethBalance: z.string(),
  ethUsdValue: z.number().optional(),
  nonce: z.number().int().nonnegative().optional(),
  firstTransaction: z.object({
    blockNumber: z.number().optional(),
    timestamp: z.string().optional()
  }).optional(),
  lastTransaction: z.object({
    blockNumber: z.number().optional(),
    timestamp: z.string().optional()
  }).optional(),
  tokenCount: z.number().int().nonnegative().default(0),
  topTokens: z.array(TokenHoldingSchema).default([]),
  explorerLinks: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
  limitations: z.array(z.string()).default([])
});
export type WalletProfile = z.infer<typeof WalletProfileSchema>;

export const TransactionSummarySchema = z.object({
  hash: z.string(),
  from: z.string().optional(),
  to: z.string().optional(),
  valueWei: z.string().default("0"),
  valueEth: z.string().optional(),
  timestamp: z.string().optional(),
  blockNumber: z.number().optional(),
  status: z.boolean().optional(),
  methodSelector: z.string().optional(),
  methodName: z.string().optional(),
  direction: z.enum(["in", "out", "self", "unknown"]).default("unknown")
});
export type TransactionSummary = z.infer<typeof TransactionSummarySchema>;

export const TransactionInspectionSchema = z.object({
  hash: z.string(),
  chainId: z.number(),
  from: z.string(),
  to: z.string().nullable(),
  valueWei: z.string(),
  valueEth: z.string(),
  gasUsed: z.string(),
  gasPriceWei: z.string().optional(),
  status: z.boolean(),
  blockNumber: z.number(),
  blockTimestamp: z.string().optional(),
  methodSelector: z.string().optional(),
  methodName: z.string().optional(),
  logCount: z.number().int().nonnegative(),
  eventSignatures: z.array(z.string()).default([]),
  failed: z.boolean(),
  contractCreation: z.boolean(),
  tokenTransfers: z.array(z.object({
    tokenAddress: z.string(),
    from: z.string().optional(),
    to: z.string().optional(),
    amountRaw: z.string().optional()
  })).default([]),
  explorerLink: z.string().url(),
  limitations: z.array(z.string()).default([])
});
export type TransactionInspection = z.infer<typeof TransactionInspectionSchema>;

export const ApprovalFindingSchema = z.object({
  source: z.enum(["erc20-approval", "permit2"]).default("erc20-approval"),
  tokenAddress: z.string(),
  owner: z.string(),
  spender: z.string(),
  allowanceRaw: z.string(),
  unlimited: z.boolean(),
  largeApproval: z.boolean(),
  expiresAt: z.string().optional(),
  nonce: z.number().optional(),
  spenderLabels: z.array(z.string()).default([]),
  spenderRiskLevel: RiskLevelSchema.default("unknown"),
  txHash: z.string().optional(),
  blockNumber: z.number().optional(),
  flagged: z.boolean(),
  reason: z.string(),
  limitations: z.array(z.string()).default([])
});
export type ApprovalFinding = z.infer<typeof ApprovalFindingSchema>;

export const ApprovalAuditSchema = z.object({
  owner: z.string(),
  chainId: z.number(),
  findings: z.array(ApprovalFindingSchema),
  sources: z.array(z.string()).default([]),
  limitations: z.array(z.string()).default([])
});
export type ApprovalAudit = z.infer<typeof ApprovalAuditSchema>;

export const SafeInfoSchema = z.object({
  isSafe: z.boolean(),
  address: z.string(),
  network: z.string(),
  owners: z.array(z.string()).default([]),
  threshold: z.number().int().positive().optional(),
  recentMultisigTransactions: z.array(z.record(z.unknown())).default([]),
  recentTokenTransfers: z.array(z.record(z.unknown())).default([]),
  pendingTransactions: z.array(z.record(z.unknown())).default([]),
  links: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
  limitations: z.array(z.string()).default([])
});
export type SafeInfo = z.infer<typeof SafeInfoSchema>;

export const RuleEvidenceSchema = z.object({
  type: z.string(),
  summary: z.string(),
  timestamp: z.string().optional(),
  data: z.record(z.unknown()).default({})
});
export type RuleEvidence = z.infer<typeof RuleEvidenceSchema>;

export const RuleResultSchema = z.object({
  id: z.string(),
  title: z.string(),
  severity: SeveritySchema,
  triggered: z.boolean(),
  confidence: z.number().min(0).max(1),
  reason: z.string(),
  evidence: z.array(RuleEvidenceSchema).default([]),
  limitations: z.array(z.string()).default([])
});
export type RuleResult = z.infer<typeof RuleResultSchema>;

export const RiskAssessmentSchema = z.object({
  score: z.number().int().min(0).max(100),
  level: RiskLevelSchema,
  triggeredReasons: z.array(z.string()).default([]),
  ruleResults: z.array(RuleResultSchema).default([]),
  limitations: z.array(z.string()).default([])
});
export type RiskAssessment = z.infer<typeof RiskAssessmentSchema>;

export interface TraceNode {
  address: string;
  depth: number;
  label?: string;
  valueWei: string;
  tokenFlows: Array<{ tokenAddress: string; amountRaw: string; direction: "in" | "out" }>;
  children: TraceNode[];
  stoppedReason?: string;
}

export const TraceNodeSchema: z.ZodType<TraceNode> = z.lazy(() => z.object({
  address: z.string(),
  depth: z.number().int().nonnegative(),
  label: z.string().optional(),
  valueWei: z.string(),
  tokenFlows: z.array(z.object({
    tokenAddress: z.string(),
    amountRaw: z.string(),
    direction: z.enum(["in", "out"])
  })),
  children: z.array(TraceNodeSchema),
  stoppedReason: z.string().optional()
}) as z.ZodType<TraceNode>);

export const ReportSchema = z.object({
  id: z.string().uuid(),
  tool: z.literal("ethSIGHT"),
  version: z.string(),
  input: z.string(),
  network: z.object({
    name: z.string(),
    chainId: z.number()
  }),
  target: ResolvedTargetSchema,
  profile: WalletProfileSchema.optional(),
  risk: RiskAssessmentSchema,
  approvals: z.array(ApprovalFindingSchema).default([]),
  safe: SafeInfoSchema.optional(),
  counterpartyLabels: z.array(AddressLabelSchema).default([]),
  transactions: z.array(TransactionSummarySchema).default([]),
  generatedAt: z.string(),
  limitations: z.array(z.string()).default([])
});
export type EthSightReport = z.infer<typeof ReportSchema>;

export interface RuleContext {
  config: EthSightConfig;
  target: ResolvedTarget;
  profile?: WalletProfile;
  labels: AddressLabel[];
  riskyAddresses: string[];
  recentTransactions: TransactionSummary[];
  approvals: ApprovalFinding[];
  safeInfo?: SafeInfo;
  now: Date;
}

export interface RuleDefinition {
  id: string;
  title: string;
  severity: Severity;
  dependencies?: string[];
  evaluate: (context: RuleContext) => Promise<RuleResult> | RuleResult;
}
