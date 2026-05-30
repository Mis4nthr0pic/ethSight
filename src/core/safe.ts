import { parseAbi } from "viem";
import type { Database } from "../db/schema.js";
import { fetchSafeFromService, safeServiceNetwork } from "../integrations/safe.js";
import type { EthSightConfig, SafeInfo } from "../types.js";
import { addressLink, safeWebLink } from "../utils/links.js";
import { assertAddress } from "../utils/validation.js";
import type { ProviderPool } from "./providerPool.js";

const safeAbi = parseAbi([
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)"
]);

export async function inspectSafe(addressInput: string, deps: {
  config: EthSightConfig;
  db?: Database;
  providerPool: ProviderPool;
}): Promise<SafeInfo> {
  const address = assertAddress(addressInput);
  const { config, providerPool } = deps;
  const limitations: string[] = [];
  let owners: string[] = [];
  let threshold: number | undefined;
  let directRead = false;

  try {
    const [ownerResult, thresholdResult] = await Promise.all([
      providerPool.withClient((client) => client.readContract({ address: address as `0x${string}`, abi: safeAbi, functionName: "getOwners" })),
      providerPool.withClient((client) => client.readContract({ address: address as `0x${string}`, abi: safeAbi, functionName: "getThreshold" }))
    ]);
    owners = [...ownerResult];
    threshold = Number(thresholdResult);
    directRead = owners.length > 0 && threshold > 0;
  } catch {
    limitations.push("Direct Safe contract reads failed; Safe Transaction Service fallback was attempted.");
  }

  const service = await fetchSafeFromService(config, address);
  if (!directRead && service) {
    owners = service.owners;
    threshold = service.threshold;
  }

  if (!directRead && !service) {
    limitations.push("Safe Transaction Service did not return Safe metadata for this address.");
  }

  const isSafe = directRead || Boolean(service?.owners?.length && service?.threshold);
  return {
    isSafe,
    address,
    network: config.networkName,
    owners,
    threshold,
    recentMultisigTransactions: service?.recentMultisigTransactions ?? [],
    recentTokenTransfers: service?.recentTokenTransfers ?? [],
    pendingTransactions: service?.pendingTransactions ?? [],
    links: [
      { label: "Safe", url: safeWebLink(address, config.chainId) },
      { label: "Explorer", url: addressLink(address, config.chainId) },
      { label: "Safe Transaction Service Network", url: `https://docs.safe.global/core-api/transaction-service-reference/${safeServiceNetwork(config)}` }
    ],
    limitations
  };
}
