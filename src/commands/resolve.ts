import type { CAC } from "cac";
import { resolveTarget } from "../core/ens.js";
import { renderJson } from "../output/index.js";
import type { ResolvedTarget } from "../types.js";
import { runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerResolveCommand(cli: CAC): void {
  const action = (target: string, options: Record<string, unknown>) => runCommand(options, async () => {
    await withRuntime(options, async (runtime) => {
      const resolved = await withSpinner("Resolving target", options, () => resolveTarget(target, runtime));
      writeOutput(options.json ? renderJson(resolved) : renderResolvedTargetText(resolved), options);
    });
  });

  cli.command("resolve <target>", "Resolve an ENS name or address to a checksummed Ethereum address.")
    .action(action);

  cli.command("ens <name>", "Get the Ethereum address for an ENS name.")
    .action(action);
}

function renderResolvedTargetText(target: ResolvedTarget): string {
  const lines = [
    `Address: ${target.address}`,
    `Input type: ${target.inputType}`,
    `ENS: ${target.ensName ?? "not provided"}`,
    `Reverse ENS: ${target.reverseName ?? "not confirmed"}`,
    `Reverse confirmed: ${target.reverseConfirmed ? "yes" : "no"}`
  ];
  if (target.limitations.length > 0) {
    lines.push("Limitations:");
    target.limitations.forEach((limitation) => lines.push(`  - ${limitation}`));
  }
  return lines.join("\n");
}
