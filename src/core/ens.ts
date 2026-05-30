import { getAddress, isAddress } from "viem";
import type { Database } from "../db/schema.js";
import type { ProviderPool } from "./providerPool.js";
import type { EthSightConfig, ResolvedTarget } from "../types.js";
import { EthSightError } from "../utils/errors.js";
import { assertAddress, looksLikeEns, normalizeEnsName } from "../utils/validation.js";

const ENS_TTL_SECONDS = 86400;

export async function resolveTarget(input: string, deps: {
  config: EthSightConfig;
  db: Database;
  providerPool: ProviderPool;
}): Promise<ResolvedTarget> {
  const trimmed = input.trim();
  if (isAddress(trimmed)) {
    const checksumAddress = getAddress(trimmed);
    const reverseName = await reverseLookup(checksumAddress, deps);
    return {
      input,
      inputType: "address",
      address: checksumAddress,
      checksumAddress,
      reverseName: reverseName.name,
      reverseConfirmed: reverseName.confirmed,
      limitations: reverseName.limitation ? [reverseName.limitation] : []
    };
  }

  if (!looksLikeEns(trimmed)) {
    throw new EthSightError("INVALID_TARGET", `"${input}" is neither an Ethereum address nor an ENS name.`, {
      suggestion: "Use a checksummed 0x address or a name such as vitalik.eth."
    });
  }

  const ensName = normalizeEnsName(trimmed);
  const cached = await deps.db.getEnsCache(ensName);
  if (cached?.resolvedAddress) {
    const checksumAddress = assertAddress(cached.resolvedAddress);
    return {
      input,
      inputType: "ens",
      address: checksumAddress,
      checksumAddress,
      ensName,
      reverseName: cached.reverseName ?? undefined,
      reverseConfirmed: cached.reverseName === ensName,
      limitations: []
    };
  }

  const address = await deps.providerPool.withClient((client) => client.getEnsAddress({ name: ensName }));
  if (!address) {
    throw new EthSightError("ENS_NOT_RESOLVED", `ENS name "${ensName}" did not resolve to an address.`, {
      suggestion: "Verify the ENS name on an explorer or try a raw address."
    });
  }
  const checksumAddress = getAddress(address);
  const reverse = await reverseLookup(checksumAddress, deps);
  await deps.db.setEnsCache(ensName, checksumAddress, reverse.name ?? null, ENS_TTL_SECONDS);

  return {
    input,
    inputType: "ens",
    address: checksumAddress,
    checksumAddress,
    ensName,
    reverseName: reverse.name,
    reverseConfirmed: reverse.name === ensName,
    limitations: reverse.limitation ? [reverse.limitation] : []
  };
}

async function reverseLookup(address: string, deps: {
  db: Database;
  providerPool: ProviderPool;
}): Promise<{ name?: string; confirmed: boolean; limitation?: string }> {
  try {
    const name = await deps.providerPool.withClient((client) => client.getEnsName({ address: address as `0x${string}` }));
    if (!name) return { confirmed: false };
    const forward = await deps.providerPool.withClient((client) => client.getEnsAddress({ name }));
    const confirmed = forward ? getAddress(forward) === getAddress(address) : false;
    await deps.db.setEnsCache(name, address, name, ENS_TTL_SECONDS);
    return { name, confirmed };
  } catch {
    return {
      confirmed: false,
      limitation: "Reverse ENS lookup was unavailable or could not be confirmed."
    };
  }
}
