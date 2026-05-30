import { formatEther, parseEther } from "viem";

export function formatEth(valueWei: bigint | string): string {
  const wei = typeof valueWei === "bigint" ? valueWei : BigInt(valueWei || "0");
  const formatted = formatEther(wei);
  const [whole, fraction = ""] = formatted.split(".");
  const trimmed = fraction.slice(0, 6).replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : whole;
}

export function formatUsd(value?: number): string {
  if (value === undefined || Number.isNaN(value)) return "unknown";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

export function clampTraceDepth(depth: number): number {
  return Math.max(0, Math.min(5, Math.trunc(depth)));
}

export function riskBar(score: number, width = 20): string {
  const filled = Math.round((Math.max(0, Math.min(100, score)) / 100) * width);
  return `${"█".repeat(filled)}${"░".repeat(width - filled)}`;
}

export function parseEthToWei(value: string): bigint {
  return parseEther(value);
}

export function truncateMiddle(value: string, head = 8, tail = 6): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

export function safeJsonStringify(value: unknown, space = 2): string {
  return JSON.stringify(value, (_key, inner) => (typeof inner === "bigint" ? inner.toString() : inner), space);
}
