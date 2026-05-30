#!/usr/bin/env node
import { cac } from "cac";
import { registerAnalyzeCommand } from "./commands/analyze.js";
import { registerApprovalsCommand } from "./commands/approvals.js";
import { registerBatchCommand } from "./commands/batch.js";
import { registerCompareCommand } from "./commands/compare.js";
import { registerConfigCommand } from "./commands/config.js";
import { registerExplainCommand } from "./commands/explain.js";
import { registerGraphCommand } from "./commands/graph.js";
import { registerResolveCommand } from "./commands/resolve.js";
import { registerSafeCommand } from "./commands/safe.js";
import { registerTimelineCommand } from "./commands/timeline.js";
import { registerTraceCommand } from "./commands/trace.js";
import { registerTxCommand } from "./commands/tx.js";
import { registerWatchCommand } from "./commands/watch.js";

const cli = cac("ethsight");

cli
  .version("0.1.0")
  .help()
  .option("--network <name>", "Network name override.")
  .option("--chain-id <id>", "Explicit chain ID override.")
  .option("--rpc-url <url>", "Primary RPC URL override.")
  .option("--json", "Write raw JSON to stdout.")
  .option("--csv", "Write CSV output when supported.")
  .option("--html", "Write self-contained HTML output when supported.")
  .option("--out <path>", "Write output to a file.")
  .option("--debug", "Print full stack traces for errors.")
  .option("--no-cache", "Disable cache reads and writes.");

registerAnalyzeCommand(cli);
registerResolveCommand(cli);
registerSafeCommand(cli);
registerTxCommand(cli);
registerTraceCommand(cli);
registerCompareCommand(cli);
registerWatchCommand(cli);
registerApprovalsCommand(cli);
registerBatchCommand(cli);
registerTimelineCommand(cli);
registerGraphCommand(cli);
registerExplainCommand(cli);
registerConfigCommand(cli);

cli.parse();
