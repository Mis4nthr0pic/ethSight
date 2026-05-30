import { getAddress } from "viem";
import { getNormalTransactions, getTokenTransactions } from "../integrations/etherscan.js";
import type { AddressLabel, EthSightConfig, TraceNode } from "../types.js";
import { assertAddress, assertTransactionHash } from "../utils/validation.js";
import type { Database } from "../db/schema.js";

export async function traceFlows(input: string, deps: {
  config: EthSightConfig;
  db: Database;
  depth: number;
}): Promise<{ root: TraceNode; limitations: string[] }> {
  const limitations: string[] = [];
  let startAddress: string;
  try {
    startAddress = assertAddress(input);
  } catch {
    assertTransactionHash(input);
    limitations.push("Transaction-hash tracing is represented as a single root until full internal transfer indexing is available.");
    startAddress = "0x0000000000000000000000000000000000000000";
  }

  if (!deps.config.etherscanApiKey) {
    limitations.push("Flow tracing requires an Etherscan-compatible API key for transaction history.");
  }

  const labels = await deps.db.listLabels();
  const root = await buildTraceNode(startAddress, 0, deps.depth, deps.config, labels, new Set([startAddress.toLowerCase()]));
  return { root, limitations };
}

async function buildTraceNode(
  address: string,
  depth: number,
  maxDepth: number,
  config: EthSightConfig,
  labels: AddressLabel[],
  seen: Set<string>
): Promise<TraceNode> {
  const label = labels.find((item) => item.address.toLowerCase() === address.toLowerCase());
  const stopLabel = label?.labels.some((value) => ["known-exchange", "exchange", "major-contract"].includes(value));
  const node: TraceNode = {
    address,
    depth,
    label: label?.labels.join(", "),
    valueWei: "0",
    tokenFlows: [],
    children: [],
    stoppedReason: stopLabel ? "Traversal stopped at known exchange or major contract label." : undefined
  };

  if (depth >= maxDepth || stopLabel || !config.etherscanApiKey) return node;

  const [normal, tokenTxs] = await Promise.all([
    getNormalTransactions(config, address, 50),
    getTokenTransactions(config, address, 50)
  ]);
  const outgoing = normal.filter((tx) => tx.from.toLowerCase() === address.toLowerCase() && tx.to);
  const tokenOutgoing = tokenTxs.filter((tx) => tx.from.toLowerCase() === address.toLowerCase() && tx.to);
  node.valueWei = outgoing.reduce((sum, tx) => sum + BigInt(tx.value || "0"), 0n).toString();
  node.tokenFlows = tokenOutgoing.slice(0, 20).map((tx) => ({
    tokenAddress: tx.contractAddress ? getAddress(tx.contractAddress) : "0x0000000000000000000000000000000000000000",
    amountRaw: tx.value || "0",
    direction: "out" as const
  }));

  const nextAddresses = [...new Set(outgoing.map((tx) => getAddress(tx.to)).filter((next) => !seen.has(next.toLowerCase())))].slice(0, 12);
  for (const next of nextAddresses) {
    seen.add(next.toLowerCase());
    node.children.push(await buildTraceNode(next, depth + 1, maxDepth, config, labels, seen));
  }
  return node;
}

export function renderTraceTree(node: TraceNode): string {
  const lines: string[] = [];
  walkTrace(node, "", true, lines);
  return lines.join("\n");
}

function walkTrace(node: TraceNode, prefix: string, last: boolean, lines: string[]): void {
  const connector = node.depth === 0 ? "" : last ? "└─ " : "├─ ";
  const label = node.label ? ` [${node.label}]` : "";
  const stopped = node.stoppedReason ? ` (${node.stoppedReason})` : "";
  lines.push(`${prefix}${connector}${node.address}${label} valueOutWei=${node.valueWei}${stopped}`);
  const childPrefix = node.depth === 0 ? "" : `${prefix}${last ? "   " : "│  "}`;
  node.children.forEach((child, index) => walkTrace(child as TraceNode, childPrefix, index === node.children.length - 1, lines));
}

export function traceToGexf(root: TraceNode): string {
  const nodes = new Map<string, TraceNode>();
  const edges: Array<{ id: string; source: string; target: string }> = [];
  walk(root, undefined);
  function walk(node: TraceNode, parent?: TraceNode): void {
    nodes.set(node.address, node);
    if (parent) edges.push({ id: `${parent.address}-${node.address}`, source: parent.address, target: node.address });
    node.children.forEach((child) => walk(child as TraceNode, node));
  }
  const nodeXml = [...nodes.values()].map((node) => `<node id="${escapeXml(node.address)}" label="${escapeXml(node.label ?? node.address)}" />`).join("\n");
  const edgeXml = edges.map((edge, index) => `<edge id="${index}" source="${escapeXml(edge.source)}" target="${escapeXml(edge.target)}" />`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gexf xmlns="http://www.gexf.net/1.2draft" version="1.2">
  <graph mode="static" defaultedgetype="directed">
    <nodes>
${nodeXml}
    </nodes>
    <edges>
${edgeXml}
    </edges>
  </graph>
</gexf>`;
}

function escapeXml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    "\"": "&quot;"
  }[char] ?? char));
}
