import type { CAC } from "cac";
import { traceFlows, renderTraceTree } from "../core/tracer.js";
import { renderJson } from "../output/index.js";
import { clampTraceDepth } from "../utils/format.js";
import { resolveAddressArgument, runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";
import { assertTransactionHash } from "../utils/validation.js";

export function registerTraceCommand(cli: CAC): void {
  cli.command("trace <target>", "Follow ETH and ERC20 flows from an address or transaction hash.")
    .option("--depth <depth>", "Trace depth, capped at 5.")
    .action((target: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        const depth = clampTraceDepth(Number(options.depth ?? runtime.config.maxTraceDepth));
        const resolvedTarget = isTransactionHash(target) ? target : await resolveAddressArgument(target, runtime);
        const trace = await withSpinner("Tracing flows", options, () => traceFlows(resolvedTarget, { config: runtime.config, db: runtime.db, depth }));
        const text = `${renderTraceTree(trace.root)}\n\nLimitations:\n${trace.limitations.map((item) => `  - ${item}`).join("\n")}`;
        writeOutput(options.json ? renderJson(trace) : text, options);
      });
    }));
}

function isTransactionHash(input: string): boolean {
  try {
    assertTransactionHash(input);
    return true;
  } catch {
    return false;
  }
}
