import { decodeAbiParameters, formatEther, getAddress, isAddress } from "viem";
import { cached } from "../db/cache.js";
import type { Database } from "../db/schema.js";
import type { EthSightConfig, TransactionInspection } from "../types.js";
import { txLink } from "../utils/links.js";
import { assertTransactionHash } from "../utils/validation.js";
import type { ProviderPool } from "./providerPool.js";
import methodSignatures from "../../data/method-signatures.json" with { type: "json" };

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

interface TxDto {
  from: string;
  to: string | null;
  valueWei: string;
  input: `0x${string}`;
  gasPriceWei?: string;
}

interface ReceiptDto {
  blockNumber: string;
  gasUsed: string;
  effectiveGasPriceWei?: string;
  status: boolean;
  logs: Array<{ address: string; topics: string[]; data: `0x${string}` }>;
}

interface BlockDto {
  timestamp: string;
}

export async function inspectTransaction(hashInput: string, deps: {
  config: EthSightConfig;
  db: Database;
  providerPool: ProviderPool;
}): Promise<TransactionInspection> {
  const hash = assertTransactionHash(hashInput);
  const { config, db, providerPool } = deps;
  const cacheEnabled = !config.noCache;
  const tags = [`tx:${hash}`, `chain:${config.chainId}`];

  const [tx, receipt] = await Promise.all([
    cached(db, `rpc:getTransaction:${config.chainId}:${hash}`, tags, config.cacheTtlSeconds, cacheEnabled, () =>
      providerPool.withClient(async (client): Promise<TxDto> => {
        const tx = await client.getTransaction({ hash });
        return {
          from: getAddress(tx.from),
          to: tx.to ? getAddress(tx.to) : null,
          valueWei: tx.value.toString(),
          input: tx.input,
          gasPriceWei: tx.gasPrice?.toString()
        };
      })
    ),
    cached(db, `rpc:getTransactionReceipt:${config.chainId}:${hash}`, tags, config.cacheTtlSeconds, cacheEnabled, () =>
      providerPool.withClient(async (client): Promise<ReceiptDto> => {
        const receipt = await client.getTransactionReceipt({ hash });
        return {
          blockNumber: receipt.blockNumber.toString(),
          gasUsed: receipt.gasUsed.toString(),
          effectiveGasPriceWei: receipt.effectiveGasPrice?.toString(),
          status: receipt.status === "success",
          logs: receipt.logs.map((log) => ({
            address: getAddress(log.address),
            topics: log.topics.filter((topic): topic is `0x${string}` => Boolean(topic)),
            data: log.data
          }))
        };
      })
    )
  ]);

  const block = await cached(db, `rpc:getBlock:${config.chainId}:${receipt.blockNumber}`, [`block:${receipt.blockNumber}`, `chain:${config.chainId}`], config.cacheTtlSeconds, cacheEnabled, () =>
    providerPool.withClient(async (client): Promise<BlockDto> => {
      const block = await client.getBlock({ blockNumber: BigInt(receipt.blockNumber) });
      return { timestamp: block.timestamp.toString() };
    })
  );

  const methodSelector = tx.input && tx.input !== "0x" ? tx.input.slice(0, 10) : undefined;
  const methodName = methodSelector ? (methodSignatures as Record<string, string>)[methodSelector] : undefined;
  const tokenTransfers = extractTokenTransfers(receipt.logs);
  const inspection: TransactionInspection = {
    hash,
    chainId: config.chainId,
    from: tx.from,
    to: tx.to,
    valueWei: tx.valueWei,
    valueEth: formatEther(BigInt(tx.valueWei)),
    gasUsed: receipt.gasUsed,
    gasPriceWei: tx.gasPriceWei ?? receipt.effectiveGasPriceWei,
    status: receipt.status,
    blockNumber: Number(receipt.blockNumber),
    blockTimestamp: new Date(Number(block.timestamp) * 1000).toISOString(),
    methodSelector,
    methodName,
    logCount: receipt.logs.length,
    eventSignatures: receipt.logs.flatMap((log) => log.topics[0] ? [log.topics[0]] : []),
    failed: !receipt.status,
    contractCreation: tx.to === null,
    tokenTransfers,
    explorerLink: txLink(hash, config.chainId),
    limitations: methodName ? [] : ["Method decoding is limited to the local method signature file."]
  };

  await db.insertTransaction({
    hash,
    chainId: config.chainId,
    blockNumber: Number(receipt.blockNumber),
    from: tx.from,
    to: tx.to ?? undefined,
    value: tx.valueWei,
    gasUsed: receipt.gasUsed,
    status: receipt.status,
    inputData: tx.input,
    logs: receipt.logs as unknown[]
  });

  return inspection;
}

function extractTokenTransfers(logs: ReceiptDto["logs"]): TransactionInspection["tokenTransfers"] {
  return logs
    .filter((log) => log.topics[0]?.toLowerCase() === TRANSFER_TOPIC)
    .map((log) => {
      const fromTopic = log.topics[1];
      const toTopic = log.topics[2];
      const amount = log.data && log.data !== "0x"
        ? decodeAbiParameters([{ type: "uint256" }], log.data)[0]?.toString()
        : undefined;
      return {
        tokenAddress: getAddress(log.address),
        from: topicToAddress(fromTopic),
        to: topicToAddress(toTopic),
        amountRaw: amount
      };
    });
}

function topicToAddress(topic?: string): string | undefined {
  if (!topic) return undefined;
  const candidate = `0x${topic.slice(-40)}`;
  return isAddress(candidate) ? getAddress(candidate) : undefined;
}
