import type { CAC } from "cac";
import { inspectTransaction } from "../core/transactionInspector.js";
import { renderJson, renderTxText } from "../output/index.js";
import { runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerTxCommand(cli: CAC): void {
  cli.command("tx <hash>", "Inspect a single transaction.")
    .action((hash: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        const tx = await withSpinner("Inspecting transaction", options, () => inspectTransaction(hash, runtime));
        writeOutput(options.json ? renderJson(tx) : renderTxText(tx), options);
      });
    }));
}
