import type { CAC } from "cac";
import { traceFlows, traceToGexf } from "../core/tracer.js";
import { clampTraceDepth } from "../utils/format.js";
import { resolveAddressArgument, runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerGraphCommand(cli: CAC): void {
  cli.command("graph <target>", "Export a GEXF graph for an address or ENS name.")
    .option("--depth <depth>", "Trace depth, capped at 5.")
    .action((address: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        const depth = clampTraceDepth(Number(options.depth ?? runtime.config.maxTraceDepth));
        const resolved = await resolveAddressArgument(address, runtime);
        const trace = await withSpinner("Building graph", options, () => traceFlows(resolved, { config: runtime.config, db: runtime.db, depth }));
        writeOutput(traceToGexf(trace.root), options);
      });
    }));
}
