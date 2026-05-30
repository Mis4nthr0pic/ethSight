import { z } from "zod";
import { RiskLevelSchema } from "../types.js";

export const RpcCacheRowSchema = z.object({
  key: z.string(),
  data: z.unknown(),
  tags: z.array(z.string()).default([]),
  createdAt: z.string(),
  expiresAt: z.string()
});
export type RpcCacheRow = z.infer<typeof RpcCacheRowSchema>;

export const EnsCacheRowSchema = z.object({
  name: z.string(),
  resolvedAddress: z.string().nullable().optional(),
  reverseName: z.string().nullable().optional(),
  resolvedAt: z.string(),
  expiresAt: z.string()
});
export type EnsCacheRow = z.infer<typeof EnsCacheRowSchema>;

export const AddressLabelRowSchema = z.object({
  address: z.string(),
  labels: z.array(z.string()).default([]),
  source: z.string(),
  riskLevel: RiskLevelSchema.default("unknown"),
  metadata: z.record(z.unknown()).default({}),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional()
});
export type AddressLabelRow = z.infer<typeof AddressLabelRowSchema>;

export interface Database {
  kind: "postgres" | "sqlite" | "memory";
  getRpcCache<T = unknown>(key: string): Promise<T | null>;
  setRpcCache(key: string, data: unknown, tags: string[], ttlSeconds: number): Promise<void>;
  invalidateCacheByTag(tag: string): Promise<number>;
  getEnsCache(name: string): Promise<EnsCacheRow | null>;
  setEnsCache(name: string, address: string | null, reverseName: string | null, ttlSeconds: number): Promise<void>;
  getLabel(address: string): Promise<AddressLabelRow | null>;
  upsertLabel(label: AddressLabelRow): Promise<void>;
  listLabels(): Promise<AddressLabelRow[]>;
  insertTransaction(transaction: {
    hash: string;
    chainId: number;
    blockNumber?: number;
    from?: string;
    to?: string;
    value?: string;
    gasUsed?: string;
    status?: boolean;
    inputData?: string;
    logs?: unknown[];
  }): Promise<void>;
  insertReport(report: {
    id: string;
    subjectAddress?: string;
    chainId: number;
    inputText: string;
    reportJson: unknown;
    riskScore: number;
    riskLevel: string;
  }): Promise<void>;
  insertHeuristicRuns(reportId: string, runs: Array<{
    id: string;
    ruleId: string;
    triggered: boolean;
    severity: string;
    confidence: number;
    evidence: unknown[];
  }>): Promise<void>;
  close(): Promise<void>;
}

export function hexToBuffer(value?: string | null): Buffer | null {
  if (!value) return null;
  return Buffer.from(value.replace(/^0x/, ""), "hex");
}

export function bufferToHex(value?: Buffer | Uint8Array | null): string | null {
  if (!value) return null;
  return `0x${Buffer.from(value).toString("hex")}`;
}
