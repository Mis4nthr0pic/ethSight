import type { CAC } from "cac";
import { resolveAddressArgument, runCommand, withRuntime } from "./common.js";

export function registerWatchCommand(cli: CAC): void {
  cli.command("watch <target>", "Poll for new transaction count changes for an address or ENS name.")
    .option("--interval <seconds>", "Polling interval in seconds.", { default: "30" })
    .action((address: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        const checksum = await resolveAddressArgument(address, runtime);
        const intervalMs = Math.max(5, Number(options.interval ?? 30)) * 1000;
        let previous = await runtime.providerPool.withClient((client) => client.getTransactionCount({ address: checksum as `0x${string}` }));
        console.log(`Watching ${checksum}. Initial nonce ${previous}. Press Ctrl+C to stop.`);
        const timer = setInterval(async () => {
          try {
            const current = await runtime.providerPool.withClient((client) => client.getTransactionCount({ address: checksum as `0x${string}` }));
            if (current !== previous) {
              console.log(`${new Date().toISOString()} nonce changed ${previous} -> ${current}. Verify new transactions on-chain.`);
              previous = current;
            }
          } catch (error) {
            console.error(`Watch poll failed: ${error instanceof Error ? error.message : String(error)}`);
          }
        }, intervalMs);
        await new Promise<void>((resolve) => {
          process.once("SIGINT", () => {
            clearInterval(timer);
            resolve();
          });
        });
      });
    }));
}
