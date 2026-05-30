import type { CAC } from "cac";
import { explainReport, readReportFile } from "../integrations/ai.js";
import { runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerExplainCommand(cli: CAC): void {
  cli.command("explain <report>", "Summarize a previously generated JSON report with optional AI.")
    .action((reportPath: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        const report = readReportFile(reportPath);
        const summary = await withSpinner("Generating AI summary", options, () => explainReport(report, runtime.config));
        writeOutput(summary, options);
      });
    }));
}
