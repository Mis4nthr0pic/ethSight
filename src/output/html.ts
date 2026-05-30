import type { EthSightReport } from "../types.js";
import { safeJsonStringify } from "../utils/format.js";

export function renderHtml(report: EthSightReport): string {
  const data = safeJsonStringify(report, 2);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>ethSIGHT report ${escapeHtml(report.target.address)}</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; background: #f7f7f4; color: #151515; }
    main { max-width: 980px; margin: 0 auto; padding: 32px 20px; }
    h1, h2 { margin: 0 0 12px; }
    section { border-top: 1px solid #d8d6cf; padding: 20px 0; }
    code, pre { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    pre { white-space: pre-wrap; background: #ffffff; border: 1px solid #d8d6cf; padding: 16px; overflow: auto; }
    .score { font-size: 40px; font-weight: 700; }
  </style>
</head>
<body>
  <main>
    <h1>ethSIGHT v${escapeHtml(report.version)}</h1>
    <p>${escapeHtml(report.target.address)} on ${escapeHtml(report.network.name)}. Heuristic output requires manual verification.</p>
    <section><h2>Risk</h2><div class="score">${report.risk.score}/100 ${escapeHtml(report.risk.level)}</div><p>${escapeHtml(report.risk.triggeredReasons.join(" ") || "No triggered heuristic signals in this report.")}</p></section>
    <section><h2>Structured JSON</h2><pre>${escapeHtml(data)}</pre></section>
  </main>
</body>
</html>`;
}

function escapeHtml(value: string): string {
  return value.replace(/[<>&'"]/g, (char) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&#39;",
    "\"": "&quot;"
  }[char] ?? char));
}
