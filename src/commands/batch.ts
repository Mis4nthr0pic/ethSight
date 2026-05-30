import { readFileSync } from "node:fs";
import type { CAC } from "cac";
import { analyzeTarget } from "../core/report.js";
import { renderJson, renderReportText, renderReportsCsv } from "../output/index.js";
import { runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerBatchCommand(cli: CAC): void {
  cli.command("batch <file>", "Analyze one address or ENS name per line.")
    .action((file: string, options: Record<string, unknown>) => runCommand(options, async () => {
      const inputs = readFileSync(file, "utf8").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      await withRuntime(options, async (runtime) => {
        const reports = await withSpinner("Running batch analysis", options, async () => {
          const output = [];
          for (const input of inputs) output.push(await analyzeTarget(input, runtime));
          return output;
        });
        const rendered = options.csv
          ? renderReportsCsv(reports)
          : options.json
            ? renderJson(reports)
            : reports.map(renderReportText).join("\n\n");
        writeOutput(rendered, options);
      });
    }));
}
