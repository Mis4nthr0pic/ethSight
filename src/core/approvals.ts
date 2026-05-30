import { erc20Abi, getAddress, isAddress, maxUint256, parseAbi } from "viem";
import { getApprovalLogs } from "../integrations/etherscan.js";
import { getBlockscoutApprovalLogs } from "../integrations/blockscout.js";
import type { ApprovalAudit, ApprovalFinding, EthSightConfig } from "../types.js";
import type { Database } from "../db/schema.js";
import type { ProviderPool } from "./providerPool.js";

const APPROVAL_TOPIC = "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925";
const PERMIT2_ADDRESS = "0x000000000022D473030F116dDEE9F6B43aC78BA3";
const PERMIT2_APPROVAL_TOPIC = "0xda9fa7c1b00402c17d0161b249b1ab8bbec047c5a52207b9c112deffd817036b";
const PERMIT2_PERMIT_TOPIC = "0xc6a377bfc4eb120024a8ac08eef205be16b817020812c73223e81d1bdb9708ec";
const MAX_UINT160 = (1n << 160n) - 1n;
const permit2Abi = parseAbi([
  "function allowance(address owner,address token,address spender) view returns (uint160 amount,uint48 expiration,uint48 nonce)"
]);

export interface ApprovalAuditOptions {
  includePermit2?: boolean;
}

export async function auditApprovals(address: string, deps: {
  config: EthSightConfig;
  db: Database;
  providerPool: ProviderPool;
}): Promise<ApprovalFinding[]> {
  return (await auditApprovalsDetailed(address, deps)).findings;
}

export async function auditApprovalsDetailed(address: string, deps: {
  config: EthSightConfig;
  db: Database;
  providerPool: ProviderPool;
}, options: ApprovalAuditOptions = {}): Promise<ApprovalAudit> {
  const owner = getAddress(address);
  const limitations: string[] = [];
  const indexerSources = new Set<string>();

  const [erc20Logs, permit2Logs] = await Promise.all([
    getIndexedApprovalLogs(deps.config, owner, limitations, indexerSources, 0, undefined, APPROVAL_TOPIC),
    options.includePermit2 === false
      ? Promise.resolve([])
      : getPermit2Logs(deps.config, owner, limitations, indexerSources)
  ]);
  const sources = [
    ...indexerSources,
    "ERC20 Approval events",
    ...(options.includePermit2 === false ? [] : ["Permit2 Approval and Permit events"])
  ];
  const latestByTokenSpender = new Map<string, { token: string; spender: string; txHash: string; blockNumber?: number }>();
  for (const log of erc20Logs) {
    const spenderTopic = log.topics[2];
    if (!spenderTopic) continue;
    const spender = topicToAddress(spenderTopic);
    if (!spender) continue;
    const token = getAddress(log.address);
    latestByTokenSpender.set(`${token.toLowerCase()}:${spender.toLowerCase()}`, {
      token,
      spender,
      txHash: log.transactionHash,
      blockNumber: Number.parseInt(log.blockNumber, 16)
    });
  }

  const findings: ApprovalFinding[] = [];
  for (const approval of latestByTokenSpender.values()) {
    const { allowance, limitations: findingLimitations } = await readErc20Allowance(owner, approval.token, approval.spender, deps.providerPool);
    if (allowance === 0n) continue;

    findings.push(await toFinding({
      source: "erc20-approval",
      tokenAddress: approval.token,
      owner,
      spender: approval.spender,
      allowanceRaw: allowance.toString(),
      txHash: approval.txHash,
      blockNumber: approval.blockNumber,
      limitations: findingLimitations
    }, deps.db));
  }

  for (const permit2Approval of latestPermit2Approvals(permit2Logs)) {
    const current = await readPermit2Allowance(owner, permit2Approval.token, permit2Approval.spender, deps.providerPool);
    if (current.allowance === 0n) continue;
    if (current.expiration !== undefined && current.expiration !== 0 && current.expiration <= Math.floor(Date.now() / 1000)) continue;

    findings.push(await toFinding({
      source: "permit2",
      tokenAddress: permit2Approval.token,
      owner,
      spender: permit2Approval.spender,
      allowanceRaw: current.allowance.toString(),
      expiresAt: current.expiration ? new Date(current.expiration * 1000).toISOString() : undefined,
      nonce: current.nonce,
      txHash: permit2Approval.txHash,
      blockNumber: permit2Approval.blockNumber,
      limitations: current.limitations
    }, deps.db));
  }

  return {
    owner,
    chainId: deps.config.chainId,
    findings: dedupeFindings(findings),
    sources,
    limitations: [...new Set(limitations)]
  };
}

async function getIndexedApprovalLogs(
  config: EthSightConfig,
  owner: string,
  limitations: string[],
  sources: Set<string>,
  fromBlock = 0,
  contractAddress?: string,
  topic0?: string
) {
  if (config.etherscanApiKey) {
    sources.add("Etherscan API V2");
    return getApprovalLogs(config, owner, fromBlock, contractAddress, topic0);
  }

  const result = await getBlockscoutApprovalLogs(config, owner, fromBlock, contractAddress, topic0);
  if (result.source) sources.add(result.source);
  if (result.limitation) limitations.push(result.limitation);
  return result.logs;
}

async function getPermit2Logs(config: EthSightConfig, owner: string, limitations: string[], sources: Set<string>) {
  const [approvals, permits] = await Promise.all([
    getIndexedApprovalLogs(config, owner, limitations, sources, 0, PERMIT2_ADDRESS, PERMIT2_APPROVAL_TOPIC),
    getIndexedApprovalLogs(config, owner, limitations, sources, 0, PERMIT2_ADDRESS, PERMIT2_PERMIT_TOPIC)
  ]);
  return [...approvals, ...permits];
}

function latestPermit2Approvals(logs: Array<{ address: string; topics: string[]; data: string; transactionHash: string; blockNumber: string }>): Array<{
  token: string;
  spender: string;
  txHash: string;
  blockNumber?: number;
}> {
  const latest = new Map<string, { token: string; spender: string; txHash: string; blockNumber?: number }>();
  for (const log of logs) {
    const token = topicToAddress(log.topics[2]);
    const spender = topicToAddress(log.topics[3]);
    if (!token || !spender) continue;
    latest.set(`${token.toLowerCase()}:${spender.toLowerCase()}`, {
      token,
      spender,
      txHash: log.transactionHash,
      blockNumber: parseBlockNumber(log.blockNumber)
    });
  }
  return [...latest.values()];
}

async function readErc20Allowance(owner: string, token: string, spender: string, providerPool: ProviderPool): Promise<{ allowance: bigint; limitations: string[] }> {
  try {
    const allowance = await providerPool.withClient((client) => client.readContract({
      address: token as `0x${string}`,
      abi: erc20Abi,
      functionName: "allowance",
      args: [owner as `0x${string}`, spender as `0x${string}`]
    }));
    return { allowance, limitations: [] };
  } catch {
    return { allowance: 0n, limitations: ["Current ERC20 allowance could not be read from the token contract."] };
  }
}

async function readPermit2Allowance(owner: string, token: string, spender: string, providerPool: ProviderPool): Promise<{ allowance: bigint; expiration?: number; nonce?: number; limitations: string[] }> {
  try {
    const result = await providerPool.withClient((client) => client.readContract({
      address: PERMIT2_ADDRESS,
      abi: permit2Abi,
      functionName: "allowance",
      args: [owner as `0x${string}`, token as `0x${string}`, spender as `0x${string}`]
    }));
    return {
      allowance: result[0],
      expiration: Number(result[1]),
      nonce: Number(result[2]),
      limitations: []
    };
  } catch {
    return { allowance: 0n, limitations: ["Current Permit2 allowance could not be read."] };
  }
}

async function toFinding(input: {
  source: ApprovalFinding["source"];
  tokenAddress: string;
  owner: string;
  spender: string;
  allowanceRaw: string;
  expiresAt?: string;
  nonce?: number;
  txHash?: string;
  blockNumber?: number;
  limitations: string[];
}, db: Database): Promise<ApprovalFinding> {
  const allowance = BigInt(input.allowanceRaw);
  const label = await db.getLabel(input.spender);
  const unlimited = input.source === "permit2" ? allowance === MAX_UINT160 : allowance === maxUint256;
  const largeApproval = unlimited || allowance > (input.source === "permit2" ? MAX_UINT160 / 1000n : maxUint256 / 1000n);
  const hasSpenderLabel = Boolean(label && label.labels.length > 0);
  const highRiskSpender = label?.riskLevel === "high";
  const flagged = largeApproval && (!hasSpenderLabel || highRiskSpender);
  return {
    source: input.source,
    tokenAddress: input.tokenAddress,
    owner: input.owner,
    spender: input.spender,
    allowanceRaw: input.allowanceRaw,
    unlimited,
    largeApproval,
    expiresAt: input.expiresAt,
    nonce: input.nonce,
    spenderLabels: label?.labels ?? [],
    spenderRiskLevel: label?.riskLevel ?? "unknown",
    txHash: input.txHash,
    blockNumber: input.blockNumber,
    flagged,
    reason: approvalReason({ flagged, highRiskSpender, hasSpenderLabel }),
    limitations: input.limitations
  };
}

function approvalReason(input: { flagged: boolean; highRiskSpender: boolean; hasSpenderLabel: boolean }): string {
  if (!input.flagged) return "Approval is active; review spender context before changing allowances.";
  if (input.highRiskSpender) return "Large or unlimited approval to a high-risk labeled spender requires manual review.";
  if (!input.hasSpenderLabel) return "Large or unlimited approval to an unlabeled spender requires manual review.";
  return "Large or unlimited approval requires manual review.";
}

function dedupeFindings(findings: ApprovalFinding[]): ApprovalFinding[] {
  return [...new Map(findings.map((finding) => [
    `${finding.source}:${finding.tokenAddress.toLowerCase()}:${finding.spender.toLowerCase()}`,
    finding
  ])).values()];
}

function topicToAddress(topic?: string): string | undefined {
  if (!topic) return undefined;
  const value = `0x${topic.slice(-40)}`;
  return isAddress(value) ? getAddress(value) : undefined;
}

function parseBlockNumber(value?: string): number | undefined {
  if (!value) return undefined;
  const parsed = value.startsWith("0x") ? Number.parseInt(value, 16) : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}
