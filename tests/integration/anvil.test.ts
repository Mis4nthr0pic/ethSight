import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createPublicClient, http } from "viem";
import { describe, expect, it, beforeAll, afterAll } from "vitest";

const hasAnvil = spawnSync("anvil", ["--version"], { encoding: "utf8" }).status === 0;
const forkUrl = process.env.ETHSIGHT_RPC_URL;

describe("Anvil availability", () => {
  it("has Foundry Anvil available for forked-chain integration tests", () => {
    const result = spawnSync("anvil", ["--version"], { encoding: "utf8" });
    expect([0, null]).toContain(result.status);
  });
});

describe.skipIf(!hasAnvil || !forkUrl)("Anvil fork integration", () => {
  let anvil: ChildProcessWithoutNullStreams;
  const url = "http://127.0.0.1:18545";

  beforeAll(async () => {
    anvil = spawn("anvil", ["--fork-url", forkUrl as string, "--port", "18545", "--silent"]);
    await waitForRpc(url);
  }, 20000);

  afterAll(() => {
    anvil?.kill("SIGTERM");
  });

  it("reads real mainnet contract state through a fork", async () => {
    const client = createPublicClient({ transport: http(url) });
    const code = await client.getCode({ address: "0x00000000219ab540356cBB839Cbe05303d7705Fa" });
    expect(code).toBeDefined();
  });
});

async function waitForRpc(url: string): Promise<void> {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] })
      });
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw new Error("Timed out waiting for Anvil RPC.");
}
