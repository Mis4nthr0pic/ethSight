import type { CAC } from "cac";
import { analyzeTarget } from "../core/report.js";
import { renderHtml, renderJson, renderReportText, renderReportsCsv } from "../output/index.js";
import { runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerAnalyzeCommand(cli: CAC): void {
  cli.command("analyze <target>", "Produce a full wallet report for an address or ENS name.")
    .action((target: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        const report = await withSpinner("Analyzing wallet", options, () => analyzeTarget(target, runtime));
        const output = options.json
          ? renderJson(report)
          : options.csv
            ? renderReportsCsv([report])
            : options.html
              ? renderHtml(report)
              : renderReportText(report);
        writeOutput(output, options);
      });
    }));
}
