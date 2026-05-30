import type { CAC } from "cac";
import { loadConfig } from "../config.js";
import { renderJson } from "../output/index.js";
import { runCommand, writeOutput } from "./common.js";

export function registerConfigCommand(cli: CAC): void {
  cli.command("config", "Display the fully resolved configuration.")
    .action((options: Record<string, unknown>) => runCommand(options, async () => {
      const config = await loadConfig(options);
      writeOutput(renderJson(config), options);
    }));
}
