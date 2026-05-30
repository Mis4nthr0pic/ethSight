import pc from "picocolors";
import { createPublicClient, http, type Chain, type PublicClient, type Transport } from "viem";
import { arbitrum, base, goerli, gnosis, mainnet, optimism, polygon, sepolia } from "viem/chains";
import type { EthSightConfig } from "../types.js";
import { EthSightError } from "../utils/errors.js";

const PUBLIC_RPC_FALLBACKS = [
  "https://ethereum-rpc.publicnode.com",
  "https://eth.llamarpc.com",
  "https://cloudflare-eth.com"
];

type CircuitState = "closed" | "open" | "half-open";

interface ProviderEndpoint {
  url: string;
  client: PublicClient<Transport, Chain | undefined>;
  bucket: TokenBucket;
  failures: number;
  circuit: CircuitState;
  openedAt?: number;
}

class TokenBucket {
  private tokens: number;
  private lastRefill = Date.now();

  constructor(private readonly capacity: number, private readonly refillPerSecond: number) {
    this.tokens = capacity;
  }

  async take(): Promise<void> {
    while (true) {
      this.refill();
      if (this.tokens >= 1) {
        this.tokens -= 1;
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  private refill(): void {
    const now = Date.now();
    const elapsedSeconds = (now - this.lastRefill) / 1000;
    if (elapsedSeconds <= 0) return;
    this.tokens = Math.min(this.capacity, this.tokens + elapsedSeconds * this.refillPerSecond);
    this.lastRefill = now;
  }
}

function chainForConfig(config: EthSightConfig): Chain {
  const knownChains: Record<number, Chain> = {
    [mainnet.id]: mainnet,
    [goerli.id]: goerli,
    [sepolia.id]: sepolia,
    [optimism.id]: optimism,
    [polygon.id]: polygon,
    [arbitrum.id]: arbitrum,
    [base.id]: base,
    [gnosis.id]: gnosis
  };
  const known = knownChains[config.chainId];
  if (known) return known;

  return {
    id: config.chainId,
    name: config.networkName,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: {
      default: { http: [config.primaryRpcUrl ?? "https://ethereum-rpc.publicnode.com"] },
      public: { http: [config.primaryRpcUrl ?? "https://ethereum-rpc.publicnode.com"] }
    }
  } as Chain;
}

export class ProviderPool {
  private readonly endpoints: ProviderEndpoint[];

  constructor(private readonly config: EthSightConfig) {
    const urls = [config.primaryRpcUrl, ...config.fallbackRpcUrls].filter(Boolean) as string[];
    if (urls.length === 0) {
      urls.push(...PUBLIC_RPC_FALLBACKS);
      console.warn(pc.yellow("No RPC URL configured. Using a public fallback; configure ETHSIGHT_RPC_URL for reliable results."));
    }
    const chain = chainForConfig(config);
    this.endpoints = urls.map((url) => ({
      url,
      client: createPublicClient({
        chain,
        transport: http(url, {
          batch: true,
          timeout: 10000
        })
      }),
      bucket: new TokenBucket(Math.max(1, Math.ceil(config.rateLimitRps)), config.rateLimitRps),
      failures: 0,
      circuit: "closed"
    }));
  }

  async withClient<T>(operation: (client: PublicClient<Transport, Chain | undefined>, url: string) => Promise<T>): Promise<T> {
    const errors: unknown[] = [];
    for (const endpoint of this.availableEndpoints()) {
      await endpoint.bucket.take();
      try {
        const result = await operation(endpoint.client, endpoint.url);
        this.markSuccess(endpoint);
        return result;
      } catch (error) {
        errors.push(error);
        this.markFailure(endpoint);
      }
    }
    throw new EthSightError("RPC_UNAVAILABLE", "All configured RPC providers failed or have open circuits.", {
      suggestion: "Check ETHSIGHT_RPC_URL, fallback RPC URLs, and network connectivity.",
      cause: errors.at(-1)
    });
  }

  private availableEndpoints(): ProviderEndpoint[] {
    const now = Date.now();
    return this.endpoints.filter((endpoint) => {
      if (endpoint.circuit !== "open") return true;
      if (endpoint.openedAt && now - endpoint.openedAt >= 30000) {
        endpoint.circuit = "half-open";
        return true;
      }
      return false;
    });
  }

  private markSuccess(endpoint: ProviderEndpoint): void {
    endpoint.failures = 0;
    endpoint.circuit = "closed";
    endpoint.openedAt = undefined;
  }

  private markFailure(endpoint: ProviderEndpoint): void {
    endpoint.failures += 1;
    if (endpoint.failures >= 5) {
      endpoint.circuit = "open";
      endpoint.openedAt = Date.now();
    }
  }
}
