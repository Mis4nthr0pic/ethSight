import { getAddress } from "viem";
import type { EthSightConfig, TransactionSummary } from "../types.js";
import { unixSecondsToIso } from "../utils/time.js";

const etherscanV2BaseUrl = "https://api.etherscan.io/v2/api";

export interface EtherscanTransaction {
  hash: string;
  blockNumber: string;
  timeStamp: string;
  from: string;
  to: string;
  value: string;
  isError?: string;
  txreceipt_status?: string;
  input?: string;
  contractAddress?: string;
  tokenSymbol?: string;
  tokenName?: string;
  tokenDecimal?: string;
}

export interface EtherscanLog {
  address: string;
  topics: string[];
  data: string;
  blockNumber: string;
  transactionHash: string;
}

function baseUrl(config: EthSightConfig): string {
  return etherscanV2BaseUrl;
}

async function callEtherscan<T>(config: EthSightConfig, params: Record<string, string>): Promise<T[]> {
  if (!config.etherscanApiKey) return [];
  const url = new URL(baseUrl(config));
  url.searchParams.set("chainid", String(config.chainId));
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("apikey", config.etherscanApiKey);
  const response = await fetch(url);
  if (!response.ok) return [];
  const json = await response.json() as { status?: string; message?: string; result?: T[] | string };
  if (!Array.isArray(json.result)) return [];
  return json.result;
}

async function callEtherscanPaged<T>(
  config: EthSightConfig,
  params: Record<string, string>,
  options: { offset?: number; maxPages?: number } = {}
): Promise<T[]> {
  const offset = options.offset ?? 1000;
  const maxPages = options.maxPages ?? 10;
  const results: T[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const pageResults = await callEtherscan<T>(config, {
      ...params,
      page: String(page),
      offset: String(offset)
    });
    results.push(...pageResults);
    if (pageResults.length < offset) break;
  }
  return results;
}

export async function getNormalTransactions(config: EthSightConfig, address: string, limit = 100): Promise<EtherscanTransaction[]> {
  return callEtherscan<EtherscanTransaction>(config, {
    module: "account",
    action: "txlist",
    address,
    startblock: "0",
    endblock: "99999999",
    page: "1",
    offset: String(limit),
    sort: "desc"
  });
}

export async function getTokenTransactions(config: EthSightConfig, address: string, limit = 100): Promise<EtherscanTransaction[]> {
  return callEtherscan<EtherscanTransaction>(config, {
    module: "account",
    action: "tokentx",
    address,
    page: "1",
    offset: String(limit),
    sort: "desc"
  });
}

export async function getApprovalLogs(config: EthSightConfig, ownerAddress: string, fromBlock = 0, contractAddress?: string, topic0?: string): Promise<EtherscanLog[]> {
  const paddedOwner = `0x${ownerAddress.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
  return callEtherscanPaged<EtherscanLog>(config, {
    module: "logs",
    action: "getLogs",
    fromBlock: String(fromBlock),
    toBlock: "latest",
    ...(contractAddress ? { address: contractAddress } : {}),
    topic0: topic0 ?? "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925",
    topic1: paddedOwner,
    topic0_1_opr: "and"
  });
}

export function toTransactionSummary(tx: EtherscanTransaction, subject?: string): TransactionSummary {
  const direction = subject
    ? tx.from.toLowerCase() === subject.toLowerCase() && tx.to.toLowerCase() === subject.toLowerCase()
      ? "self"
      : tx.from.toLowerCase() === subject.toLowerCase()
        ? "out"
        : tx.to.toLowerCase() === subject.toLowerCase()
          ? "in"
          : "unknown"
    : "unknown";
  return {
    hash: tx.hash,
    from: safeChecksum(tx.from),
    to: tx.to ? safeChecksum(tx.to) : undefined,
    valueWei: tx.value || "0",
    timestamp: unixSecondsToIso(tx.timeStamp),
    blockNumber: Number(tx.blockNumber),
    status: tx.isError === "1" || tx.txreceipt_status === "0" ? false : tx.txreceipt_status ? true : undefined,
    methodSelector: tx.input && tx.input.length >= 10 ? tx.input.slice(0, 10) : undefined,
    direction
  };
}

function safeChecksum(address?: string): string | undefined {
  if (!address) return undefined;
  try {
    return getAddress(address);
  } catch {
    return address;
  }
}
