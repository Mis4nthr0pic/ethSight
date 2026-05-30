import type { EthSightConfig } from "../types.js";

export async function getEthUsdPrice(config: EthSightConfig): Promise<number | undefined> {
  const url = new URL("https://api.coingecko.com/api/v3/simple/price");
  url.searchParams.set("ids", "ethereum");
  url.searchParams.set("vs_currencies", "usd");
  const headers: Record<string, string> = {};
  if (config.coinGeckoApiKey) headers["x-cg-demo-api-key"] = config.coinGeckoApiKey;

  try {
    const response = await fetch(url, { headers });
    if (!response.ok) return undefined;
    const json = await response.json() as { ethereum?: { usd?: number } };
    return json.ethereum?.usd;
  } catch {
    return undefined;
  }
}
