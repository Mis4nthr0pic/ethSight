import type { EthSightConfig } from "../types.js";
import { safeNetworkName } from "../utils/links.js";

const safeApiByChain: Record<number, string> = {
  1: "https://safe-transaction-mainnet.safe.global",
  10: "https://safe-transaction-optimism.safe.global",
  100: "https://safe-transaction-gnosis-chain.safe.global",
  137: "https://safe-transaction-polygon.safe.global",
  42161: "https://safe-transaction-arbitrum.safe.global",
  8453: "https://safe-transaction-base.safe.global"
};

export async function fetchSafeFromService(config: EthSightConfig, address: string): Promise<{
  owners: string[];
  threshold?: number;
  recentMultisigTransactions: Array<Record<string, unknown>>;
  recentTokenTransfers: Array<Record<string, unknown>>;
  pendingTransactions: Array<Record<string, unknown>>;
} | null> {
  const base = safeApiByChain[config.chainId];
  if (!base) return null;

  try {
    const [info, multisig, transfers, pending] = await Promise.all([
      fetchJson<{ owners?: string[]; threshold?: number }>(`${base}/api/v1/safes/${address}/`),
      fetchJson<{ results?: unknown[] }>(`${base}/api/v1/safes/${address}/multisig-transactions/?limit=20`),
      fetchJson<{ results?: unknown[] }>(`${base}/api/v1/safes/${address}/transfers/?limit=20`),
      fetchJson<{ results?: unknown[] }>(`${base}/api/v1/safes/${address}/multisig-transactions/?executed=false&limit=20`)
    ]);
    if (!info) return null;
    return {
      owners: info.owners ?? [],
      threshold: info.threshold,
      recentMultisigTransactions: records(multisig?.results),
      recentTokenTransfers: records(transfers?.results),
      pendingTransactions: records(pending?.results)
    };
  } catch {
    return null;
  }
}

function records(value?: unknown[]): Array<Record<string, unknown>> {
  return (value ?? []).filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item));
}

export function safeServiceNetwork(config: EthSightConfig): string {
  return safeNetworkName(config.chainId);
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const response = await fetch(url);
  if (!response.ok) return null;
  return response.json() as Promise<T>;
}
