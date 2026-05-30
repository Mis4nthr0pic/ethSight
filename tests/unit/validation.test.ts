import { describe, expect, it } from "vitest";
import { assertAddress, assertTransactionHash, looksLikeEns, normalizeEnsName } from "../../src/utils/validation.js";

describe("validation helpers", () => {
  it("checksums valid Ethereum addresses", () => {
    expect(assertAddress("0x00000000219ab540356cbb839cbe05303d7705fa")).toBe("0x00000000219ab540356cBB839Cbe05303d7705Fa");
  });

  it("detects ENS-like input", () => {
    expect(looksLikeEns("vitalik.eth")).toBe(true);
    expect(looksLikeEns("0x00000000219ab540356cbb839cbe05303d7705fa")).toBe(false);
  });

  it("normalizes ENS names", () => {
    expect(normalizeEnsName("vitalik.eth")).toBe("vitalik.eth");
  });

  it("rejects malformed transaction hashes", () => {
    expect(() => assertTransactionHash("0x1234")).toThrow(/transaction hash/);
  });
});
