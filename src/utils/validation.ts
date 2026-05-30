import { getAddress, isAddress } from "viem";
import { normalize } from "viem/ens";
import { EthSightError } from "./errors.js";

export function assertAddress(input: string): string {
  if (!isAddress(input)) {
    throw new EthSightError("INVALID_ADDRESS", `"${input}" is not a valid Ethereum address.`, {
      suggestion: "Use a 0x-prefixed 20-byte address or an ENS name."
    });
  }
  return getAddress(input);
}

export function looksLikeEns(input: string): boolean {
  return input.includes(".") && !input.startsWith("0x");
}

export function normalizeEnsName(input: string): string {
  try {
    return normalize(input);
  } catch (error) {
    throw new EthSightError("INVALID_ENS_NAME", `"${input}" is not a valid ENS name.`, {
      suggestion: "Check the name spelling and Unicode normalization.",
      cause: error
    });
  }
}

export function assertTransactionHash(input: string): `0x${string}` {
  if (!/^0x[a-fA-F0-9]{64}$/.test(input)) {
    throw new EthSightError("INVALID_TX_HASH", `"${input}" is not a valid transaction hash.`, {
      suggestion: "Use a 0x-prefixed 32-byte transaction hash."
    });
  }
  return input as `0x${string}`;
}
