import { formatEther, getAddress } from "viem";
import { cached } from "../db/cache.js";
import type { Database } from "../db/schema.js";
import { getEthUsdPrice } from "../integrations/coingecko.js";
import { getNormalTransactions, getTokenTransactions, toTransactionSummary } from "../integrations/etherscan.js";
import type { EthSightConfig, ResolvedTarget, TransactionSummary, WalletProfile } from "../types.js";
import { addressLink } from "../utils/links.js";
import { unixSecondsToIso } from "../utils/time.js";
import type { ProviderPool } from "./providerPool.js";

export async function profileWallet(target: ResolvedTarget, deps: {
  config: EthSightConfig;
  db: Database;
  providerPool: ProviderPool;
}): Promise<{ profile: WalletProfile; recentTransactions: TransactionSummary[] }> {
  const { config, db, providerPool } = deps;
  const cacheEnabled = !config.noCache;
  const tags = [`address:${target.address}`, `chain:${config.chainId}`, "profile"];

  const [balanceWei, nonce, code, ethUsd, normalTxs, tokenTxs] = await Promise.all([
    cached(db, `balance:${config.chainId}:${target.address}`, tags, config.cacheTtlSeconds, cacheEnabled, () =>
      providerPool.withClient((client) => client.getBalance({ address: target.address as `0x${string}` })).then(String)
    ),
    cached(db, `nonce:${config.chainId}:${target.address}`, tags, config.cacheTtlSeconds, cacheEnabled, () =>
      providerPool.withClient((client) => client.getTransactionCount({ address: target.address as `0x${string}` }))
    ),
    cached(db, `code:${config.chainId}:${target.address}`, tags, config.cacheTtlSeconds, cacheEnabled, () =>
      providerPool.withClient((client) => client.getCode({ address: target.address as `0x${string}` }))
    ),
    cached(db, "coingecko:eth-usd", ["coingecko", "price"], 300, cacheEnabled, () => getEthUsdPrice(config)),
    cached(db, `etherscan:txlist:${config.chainId}:${target.address}`, tags, config.cacheTtlSeconds, cacheEnabled, () =>
      getNormalTransactions(config, target.address, 200)
    ),
    cached(db, `etherscan:tokentx:${config.chainId}:${target.address}`, tags, config.cacheTtlSeconds, cacheEnabled, () =>
      getTokenTransactions(config, target.address, 200)
    )
  ]);

  const ethBalance = formatEther(BigInt(balanceWei));
  const recentTransactions = normalTxs.map((tx) => toTransactionSummary(tx, target.address));
  const sorted = [...normalTxs].sort((a, b) => Number(a.blockNumber) - Number(b.blockNumber));
  const first = sorted[0];
  const last = sorted.at(-1);
  const tokenSummary = summarizeTokens(tokenTxs);
  const limitations: string[] = [];

  if (!config.etherscanApiKey) {
    limitations.push("First/last transaction dates and token exposure require an Etherscan-compatible API key for complete coverage.");
  }
  if (ethUsd === undefined) {
    limitations.push("ETH/USD conversion was unavailable from CoinGecko.");
  }
  if (tokenSummary.length === 0) {
    limitations.push("ERC20 token balances are best-effort and may be incomplete without an indexer.");
  }

  const balanceUsd = ethUsd === undefined ? undefined : Number(ethBalance) * ethUsd;
  const profile: WalletProfile = {
    address: target.address,
    ensName: target.ensName,
    reverseName: target.reverseName,
    walletType: code && code !== "0x" ? "contract" : "eoa",
    ethBalanceWei: balanceWei,
    ethBalance,
    ethUsdValue: balanceUsd,
    nonce,
    firstTransaction: first ? { blockNumber: Number(first.blockNumber), timestamp: unixSecondsToIso(first.timeStamp) } : undefined,
    lastTransaction: last ? { blockNumber: Number(last.blockNumber), timestamp: unixSecondsToIso(last.timeStamp) } : undefined,
    tokenCount: tokenSummary.length,
    topTokens: tokenSummary.slice(0, 20),
    explorerLinks: [{ label: "Explorer", url: addressLink(target.address, config.chainId) }],
    limitations
  };

  return { profile, recentTransactions };
}

function summarizeTokens(txs: Array<{
  contractAddress?: string;
  tokenSymbol?: string;
  tokenName?: string;
  tokenDecimal?: string;
  value?: string;
}>): WalletProfile["topTokens"] {
  const byToken = new Map<string, {
    tokenAddress: string;
    symbol?: string;
    name?: string;
    balanceRaw: bigint;
    decimals?: number;
  }>();

  for (const tx of txs) {
    if (!tx.contractAddress) continue;
    let tokenAddress: string;
    try {
      tokenAddress = getAddress(tx.contractAddress);
    } catch {
      continue;
    }
    const entry = byToken.get(tokenAddress) ?? {
      tokenAddress,
      symbol: tx.tokenSymbol,
      name: tx.tokenName,
      balanceRaw: 0n,
      decimals: tx.tokenDecimal ? Number(tx.tokenDecimal) : undefined
    };
    entry.balanceRaw += BigInt(tx.value ?? "0");
    byToken.set(tokenAddress, entry);
  }

  return [...byToken.values()]
    .sort((a, b) => Number(b.balanceRaw - a.balanceRaw))
    .map((entry) => ({
      tokenAddress: entry.tokenAddress,
      symbol: entry.symbol,
      name: entry.name,
      balanceRaw: entry.balanceRaw.toString(),
      balanceFormatted: entry.decimals !== undefined ? formatToken(entry.balanceRaw, entry.decimals) : undefined
    }));
}

function formatToken(value: bigint, decimals: number): string {
  const base = 10n ** BigInt(decimals);
  const whole = value / base;
  const fraction = (value % base).toString().padStart(decimals, "0").slice(0, 6).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}
