import type { CAC } from "cac";
import { getNormalTransactions } from "../integrations/etherscan.js";
import { renderJson } from "../output/index.js";
import { requireEtherscan, resolveAddressArgument, runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerCompareCommand(cli: CAC): void {
  cli.command("compare <targetA> <targetB>", "Find shared counterparties or funding sources for addresses or ENS names.")
    .action((addressA: string, addressB: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        requireEtherscan(runtime.config);
        const [a, b] = await Promise.all([
          resolveAddressArgument(addressA, runtime),
          resolveAddressArgument(addressB, runtime)
        ]);
        const result = await withSpinner("Comparing addresses", options, async () => {
          const [aTxs, bTxs] = await Promise.all([
            getNormalTransactions(runtime.config, a, 300),
            getNormalTransactions(runtime.config, b, 300)
          ]);
          const aCounterparties = counterparties(a, aTxs);
          const bCounterparties = counterparties(b, bTxs);
          const shared = [...aCounterparties].filter((item) => bCounterparties.has(item));
          return { addressA: a, addressB: b, sharedCounterparties: shared, limitations: ["Shared counterparties are heuristics, not proof of common ownership or coordination."] };
        });
        const text = `Shared counterparties (${result.sharedCounterparties.length}):\n${result.sharedCounterparties.map((item) => `  - ${item}`).join("\n")}\n\nLimitations:\n  - ${result.limitations.join("\n  - ")}`;
        writeOutput(options.json ? renderJson(result) : text, options);
      });
    }));
}

function counterparties(subject: string, txs: Array<{ from: string; to: string }>): Set<string> {
  return new Set(txs.flatMap((tx) => [tx.from, tx.to]).filter((value) => value && value.toLowerCase() !== subject.toLowerCase()));
}
