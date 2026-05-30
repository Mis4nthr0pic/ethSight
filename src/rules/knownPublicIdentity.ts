import type { RuleDefinition } from "../types.js";

const wellKnownEns = new Set(["vitalik.eth", "ethereum.eth"]);

export const knownPublicIdentityRule: RuleDefinition = {
  id: "known-public-identity",
  title: "Known public identity",
  severity: "low",
  evaluate(context) {
    const name = context.target.ensName ?? context.target.reverseName;
    const triggered = name ? wellKnownEns.has(name.toLowerCase()) : false;
    return {
      id: this.id,
      title: this.title,
      severity: this.severity,
      triggered,
      confidence: triggered ? 0.6 : 0,
      reason: triggered ? "The address has a well-known public ENS context; use extra care before publishing interpretations." : "No known public identity signal was observed.",
      evidence: triggered ? [{ type: "ens", summary: name ?? "ENS", data: { name } }] : [],
      limitations: ["ENS names can change ownership and do not prove current real-world control."]
    };
  }
};
