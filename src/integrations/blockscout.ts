import type { EthSightConfig } from "../types.js";
import type { EtherscanLog } from "./etherscan.js";

const blockscoutApiUrls: Record<number, string> = {
  1: "https://eth.blockscout.com/api"
};

interface BlockscoutLog {
  address: string;
  topics: Array<string | null>;
  data: string;
  blockNumber: string;
  transactionHash: string;
}

interface BlockscoutResult {
  logs: EtherscanLog[];
  source?: string;
  limitation?: string;
}

interface BlockscoutResponse {
  status?: string;
  message?: string;
  result?: BlockscoutLog[] | string;
}

export async function getBlockscoutApprovalLogs(
  config: EthSightConfig,
  ownerAddress: string,
  fromBlock = 0,
  contractAddress?: string,
  topic0 = "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925"
): Promise<BlockscoutResult> {
  const baseUrl = blockscoutApiUrls[config.chainId];
  if (!baseUrl) {
    return {
      logs: [],
      limitation: `No public Blockscout approval log API is configured for chain ID ${config.chainId}. Configure ETHERSCAN_API_KEY for indexed approval coverage on this chain.`
    };
  }

  const paddedOwner = `0x${ownerAddress.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
  try {
    const logs = await callBlockscoutPaged(baseUrl, {
      module: "logs",
      action: "getLogs",
      fromBlock: String(fromBlock),
      toBlock: "latest",
      ...(contractAddress ? { address: contractAddress } : {}),
      topic0,
      topic1: paddedOwner,
      topic0_1_opr: "and"
    });

    return {
      logs,
      source: "Blockscout public logs API"
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Blockscout error";
    return {
      logs: [],
      limitation: `Blockscout public approval log lookup failed: ${message}. Configure ETHERSCAN_API_KEY for an alternate indexed source.`
    };
  }
}

async function callBlockscoutPaged(baseUrl: string, params: Record<string, string>): Promise<EtherscanLog[]> {
  const offset = 1000;
  const maxPages = 20;
  const logs: EtherscanLog[] = [];

  for (let page = 1; page <= maxPages; page += 1) {
    const url = new URL(baseUrl);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    url.searchParams.set("page", String(page));
    url.searchParams.set("offset", String(offset));

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const body = await response.json() as BlockscoutResponse;
    if (typeof body.result === "string") {
      if (/no logs found/i.test(body.result) || /no records found/i.test(body.result)) return logs;
      throw new Error(body.result);
    }

    const pageLogs = Array.isArray(body.result) ? body.result.map(normalizeBlockscoutLog) : [];
    logs.push(...pageLogs);
    if (pageLogs.length < offset) break;
  }

  return logs;
}

function normalizeBlockscoutLog(log: BlockscoutLog): EtherscanLog {
  return {
    address: log.address,
    topics: log.topics.filter((topic): topic is string => typeof topic === "string"),
    data: log.data,
    blockNumber: log.blockNumber,
    transactionHash: log.transactionHash
  };
}
