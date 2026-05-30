const explorerByChain: Record<number, string> = {
  1: "https://etherscan.io",
  5: "https://goerli.etherscan.io",
  11155111: "https://sepolia.etherscan.io",
  10: "https://optimistic.etherscan.io",
  137: "https://polygonscan.com",
  42161: "https://arbiscan.io",
  8453: "https://basescan.org"
};

const safeNetworkByChain: Record<number, string> = {
  1: "eth",
  10: "oeth",
  100: "gno",
  137: "matic",
  42161: "arb1",
  8453: "base"
};

export function explorerBaseUrl(chainId: number): string {
  return explorerByChain[chainId] ?? "https://etherscan.io";
}

export function addressLink(address: string, chainId: number): string {
  return `${explorerBaseUrl(chainId)}/address/${address}`;
}

export function txLink(hash: string, chainId: number): string {
  return `${explorerBaseUrl(chainId)}/tx/${hash}`;
}

export function safeWebLink(address: string, chainId: number): string {
  const network = safeNetworkByChain[chainId] ?? "eth";
  return `https://app.safe.global/home?safe=${network}:${address}`;
}

export function safeNetworkName(chainId: number): string {
  return safeNetworkByChain[chainId] ?? "eth";
}
