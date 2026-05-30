import { writeFileSync } from "node:fs";
import path from "node:path";
import { createSpinner } from "nanospinner";
import pc from "picocolors";
import { loadConfig } from "../config.js";
import { createDatabase } from "../db/client.js";
import { seedDefaultLabels } from "../db/labels.js";
import type { Database } from "../db/schema.js";
import type { EthSightConfig } from "../types.js";
import { EthSightError, toEthSightError } from "../utils/errors.js";
import { ProviderPool } from "../core/providerPool.js";
import { resolveTarget } from "../core/ens.js";

export interface Runtime {
  config: EthSightConfig;
  db: Database;
  providerPool: ProviderPool;
}

export async function createRuntime(options: Record<string, unknown>): Promise<Runtime> {
  const config = await loadConfig(options);
  const db = await createDatabase(config);
  await seedDefaultLabels(db);
  return {
    config,
    db,
    providerPool: new ProviderPool(config)
  };
}

export async function withRuntime<T>(
  options: Record<string, unknown>,
  fn: (runtime: Runtime) => Promise<T>
): Promise<T> {
  const runtime = await createRuntime(options);
  try {
    return await fn(runtime);
  } finally {
    await runtime.db.close();
  }
}

export async function runCommand(options: Record<string, unknown>, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (error) {
    const debug = Boolean(options.debug);
    printError(error, debug);
    process.exitCode = 1;
  }
}

export async function withSpinner<T>(message: string, options: Record<string, unknown>, fn: () => Promise<T>): Promise<T> {
  const shouldSpin = !options.json && !options.csv && !options.out && process.stdout.isTTY;
  if (!shouldSpin) return fn();
  const spinner = createSpinner(message).start();
  try {
    const result = await fn();
    spinner.success({ text: `${message} done` });
    return result;
  } catch (error) {
    spinner.error({ text: `${message} failed` });
    throw error;
  }
}

export function writeOutput(content: string, options: Record<string, unknown>): void {
  const out = (options.out as string | undefined) ?? (options.output as string | undefined);
  if (out) {
    const filePath = path.resolve(out);
    writeFileSync(filePath, content);
    console.log(`Wrote ${filePath}`);
    return;
  }
  console.log(content);
}

export function printError(error: unknown, debug = false): void {
  const ethError = toEthSightError(error);
  if (debug) {
    console.error(ethError.stack ?? ethError.message);
    if (ethError.cause instanceof Error) console.error(ethError.cause.stack ?? ethError.cause.message);
    return;
  }
  console.error(pc.red(`${ethError.code}: ${ethError.message}`));
  if (ethError.suggestion) console.error(pc.yellow(`Suggestion: ${ethError.suggestion}`));
}

export function requireEtherscan(config: EthSightConfig): void {
  if (!config.etherscanApiKey) {
    throw new EthSightError("ETHERSCAN_API_KEY_MISSING", "This command requires indexed transaction history.", {
      suggestion: "Set ETHERSCAN_API_KEY or use a command that only needs RPC reads."
    });
  }
}

export async function resolveAddressArgument(input: string, runtime: Runtime): Promise<string> {
  const target = await resolveTarget(input, {
    config: runtime.config,
    db: runtime.db,
    providerPool: runtime.providerPool
  });
  return target.address;
}
