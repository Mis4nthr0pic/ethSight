import type { RuleDefinition } from "../types.js";
import { approvalUnknownSpenderRule } from "./approvalUnknownSpender.js";
import { failedTransactionBurstRule } from "./failedTransactionBurst.js";
import { knownPublicIdentityRule } from "./knownPublicIdentity.js";
import { largeOutgoingTransferRule } from "./largeOutgoingTransfer.js";
import { newWalletHighValueRule } from "./newWalletHighValue.js";
import { rapidOutgoingActivityRule } from "./rapidOutgoingActivity.js";
import { riskyCounterpartyRule } from "./riskyCounterparty.js";
import { safePendingActivityRule } from "./safePendingActivity.js";

export const defaultRules: RuleDefinition[] = [
  largeOutgoingTransferRule,
  rapidOutgoingActivityRule,
  newWalletHighValueRule,
  riskyCounterpartyRule,
  failedTransactionBurstRule,
  approvalUnknownSpenderRule,
  safePendingActivityRule,
  knownPublicIdentityRule
];
