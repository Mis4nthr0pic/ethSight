import type { CAC } from "cac";
import { inspectSafe } from "../core/safe.js";
import { renderJson, renderSafeText } from "../output/index.js";
import { resolveAddressArgument, runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerSafeCommand(cli: CAC): void {
  cli.command("safe <target>", "Inspect Safe smart account configuration and recent activity for an address or ENS name.")
    .action((address: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        const resolved = await resolveAddressArgument(address, runtime);
        const safe = await withSpinner("Inspecting Safe", options, () => inspectSafe(resolved, runtime));
        writeOutput(options.json ? renderJson(safe) : renderSafeText(safe), options);
      });
    }));
}
