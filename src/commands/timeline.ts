import type { CAC } from "cac";
import { getNormalTransactions } from "../integrations/etherscan.js";
import { renderJson } from "../output/index.js";
import { requireEtherscan, resolveAddressArgument, runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerTimelineCommand(cli: CAC): void {
  cli.command("timeline <target>", "Produce a chronological activity summary for an address or ENS name.")
    .action((address: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        requireEtherscan(runtime.config);
        const checksum = await resolveAddressArgument(address, runtime);
        const timeline = await withSpinner("Building timeline", options, async () => {
          const txs = await getNormalTransactions(runtime.config, checksum, 500);
          const buckets = new Map<string, { count: number; valueWei: bigint; failed: number }>();
          for (const tx of txs) {
            const day = new Date(Number(tx.timeStamp) * 1000).toISOString().slice(0, 10);
            const bucket = buckets.get(day) ?? { count: 0, valueWei: 0n, failed: 0 };
            bucket.count += 1;
            bucket.valueWei += BigInt(tx.value || "0");
            if (tx.isError === "1" || tx.txreceipt_status === "0") bucket.failed += 1;
            buckets.set(day, bucket);
          }
          return [...buckets.entries()].sort().map(([date, bucket]) => ({ date, count: bucket.count, valueWei: bucket.valueWei.toString(), failed: bucket.failed }));
        });
        const text = timeline.map((item) => `${item.date} count=${item.count} valueWei=${item.valueWei} failed=${item.failed}`).join("\n");
        writeOutput(options.json ? renderJson(timeline) : text, options);
      });
    }));
}
