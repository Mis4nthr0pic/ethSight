import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, resolveConfigLayers } from "../../src/config.js";

describe("configuration resolution", () => {
  it("applies later layers over earlier layers", () => {
    const config = resolveConfigLayers([
      DEFAULT_CONFIG,
      { networkName: "mainnet", chainId: 1, cacheTtlSeconds: 3600 },
      { networkName: "sepolia", chainId: 11155111 },
      { cacheTtlSeconds: 120, maxTraceDepth: 9 }
    ]);

    expect(config.networkName).toBe("sepolia");
    expect(config.chainId).toBe(11155111);
    expect(config.cacheTtlSeconds).toBe(120);
    expect(config.maxTraceDepth).toBe(5);
  });
});
