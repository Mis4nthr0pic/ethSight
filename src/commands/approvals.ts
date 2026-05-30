import type { CAC } from "cac";
import { auditApprovalsDetailed } from "../core/approvals.js";
import { renderJson } from "../output/index.js";
import { resolveAddressArgument, runCommand, withRuntime, withSpinner, writeOutput } from "./common.js";

export function registerApprovalsCommand(cli: CAC): void {
  cli.command("approvals <target>", "Audit active ERC20 approvals for an address or ENS name.")
    .option("--no-permit2", "Skip Permit2 allowance checks.")
    .action((address: string, options: Record<string, unknown>) => runCommand(options, async () => {
      await withRuntime(options, async (runtime) => {
        const checksum = await resolveAddressArgument(address, runtime);
        const audit = await withSpinner("Auditing approvals", options, () => auditApprovalsDetailed(checksum, runtime, {
          includePermit2: options.permit2 !== false
        }));
        const text = renderApprovalAuditText(audit);
        writeOutput(options.json ? renderJson(audit) : text, options);
      });
    }));
}

function renderApprovalAuditText(audit: Awaited<ReturnType<typeof auditApprovalsDetailed>>): string {
  const lines = [
    `Owner: ${audit.owner}`,
    `Sources: ${audit.sources.join(", ")}`,
    `Active approvals: ${audit.findings.length}`
  ];
  if (audit.findings.length === 0) {
    lines.push("No active approval findings were available from configured sources.");
  } else {
    audit.findings.forEach((approval) => {
      const expiry = approval.expiresAt ? ` expires=${approval.expiresAt}` : "";
      const labels = approval.spenderLabels.length ? ` labels=${approval.spenderLabels.join("|")}` : "";
      lines.push(`${approval.flagged ? "REVIEW" : "INFO"} ${approval.source} token=${approval.tokenAddress} spender=${approval.spender}${labels} allowance=${approval.allowanceRaw}${expiry} reason=${approval.reason}`);
    });
  }
  if (audit.limitations.length > 0) {
    lines.push("Limitations:");
    audit.limitations.forEach((limitation) => lines.push(`  - ${limitation}`));
  }
  return lines.join("\n");
}
