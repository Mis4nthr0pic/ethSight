import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import dotenv from "dotenv";
import { ConfigSchema, type EthSightConfig } from "./types.js";
import { EthSightError } from "./utils/errors.js";
import { clampTraceDepth } from "./utils/format.js";

dotenv.config();

export const DEFAULT_CONFIG: EthSightConfig = ConfigSchema.parse({
  fallbackRpcUrls: [],
  networkName: "mainnet",
  chainId: 1,
  databaseUrl: "postgres://ethsight:ethsight@localhost:5432/ethsight",
  cacheTtlSeconds: 3600,
  aiProvider: "none",
  maxTraceDepth: 2,
  rateLimitRps: 10,
  debug: false,
  noCache: false,
  outputFormat: "text"
});

type PartialConfig = Partial<EthSightConfig>;

function parseJsonFile(filePath: string): PartialConfig {
  if (!existsSync(filePath)) return {};
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as PartialConfig;
  } catch (error) {
    throw new EthSightError("CONFIG_PARSE_ERROR", `Could not parse ${filePath}.`, {
      suggestion: "Make sure the file contains valid JSON.",
      cause: error
    });
  }
}

async function loadLocalConfig(cwd: string): Promise<PartialConfig> {
  const localConfigPath = path.join(cwd, "ethsight.config.js");
  if (!existsSync(localConfigPath)) return {};
  try {
    const mod = await import(`${pathToFileURL(localConfigPath).href}?t=${Date.now()}`);
    return (mod.default ?? mod.config ?? {}) as PartialConfig;
  } catch (error) {
    throw new EthSightError("CONFIG_LOAD_ERROR", `Could not load ${localConfigPath}.`, {
      suggestion: "Export a plain config object as default or named config.",
      cause: error
    });
  }
}

function splitCsv(value?: string): string[] {
  if (!value) return [];
  return value.split(",").map((part) => part.trim()).filter(Boolean);
}

function numberEnv(value?: string): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function boolFlag(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value !== "false";
  return Boolean(value);
}

function envConfig(): PartialConfig {
  const chainId = numberEnv(process.env.ETHSIGHT_CHAIN_ID);
  const cacheTtlSeconds = numberEnv(process.env.ETHSIGHT_CACHE_TTL_SECONDS);
  const maxTraceDepth = numberEnv(process.env.ETHSIGHT_MAX_TRACE_DEPTH);
  const rateLimitRps = numberEnv(process.env.ETHSIGHT_RATE_LIMIT_RPS);

  return {
    primaryRpcUrl: process.env.ETHSIGHT_RPC_URL || undefined,
    fallbackRpcUrls: splitCsv(process.env.ETHSIGHT_FALLBACK_RPC_URLS),
    networkName: process.env.ETHSIGHT_NETWORK || undefined,
    chainId,
    databaseUrl: process.env.ETHSIGHT_DATABASE_URL || process.env.DATABASE_URL || undefined,
    cacheTtlSeconds,
    aiProvider: (process.env.ETHSIGHT_AI_PROVIDER as EthSightConfig["aiProvider"]) || undefined,
    aiModel: process.env.ETHSIGHT_AI_MODEL || undefined,
    maxTraceDepth,
    rateLimitRps,
    etherscanApiKey: process.env.ETHERSCAN_API_KEY || undefined,
    coinGeckoApiKey: process.env.COINGECKO_API_KEY || undefined
  };
}

export function cliConfig(options: Record<string, unknown> = {}): PartialConfig {
  const outputFormat = options.json ? "json" : options.csv ? "csv" : options.html ? "html" : undefined;
  const chainId = options.chainId ? Number(options.chainId) : undefined;
  const maxTraceDepth = options.depth ? Number(options.depth) : undefined;

  return {
    primaryRpcUrl: (options.rpcUrl as string | undefined) ?? undefined,
    networkName: (options.network as string | undefined) ?? undefined,
    chainId: Number.isFinite(chainId) ? chainId : undefined,
    maxTraceDepth: Number.isFinite(maxTraceDepth) ? maxTraceDepth : undefined,
    debug: boolFlag(options.debug),
    noCache: boolFlag(options.cache === false ? true : options.noCache),
    outputFormat,
    outputFile: (options.out as string | undefined) ?? (options.output as string | undefined) ?? undefined
  };
}

function cleanUndefined(config: PartialConfig): PartialConfig {
  return Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined)) as PartialConfig;
}

export function resolveConfigLayers(layers: PartialConfig[]): EthSightConfig {
  const merged = layers.reduce<PartialConfig>((acc, layer) => ({ ...acc, ...cleanUndefined(layer) }), {});
  if (merged.maxTraceDepth !== undefined) merged.maxTraceDepth = clampTraceDepth(merged.maxTraceDepth);
  return ConfigSchema.parse(merged);
}

export async function loadConfig(options: Record<string, unknown> = {}, cwd = process.cwd()): Promise<EthSightConfig> {
  const homeConfig = parseJsonFile(path.join(homedir(), ".ethsightrc.json"));
  const localConfig = await loadLocalConfig(cwd);
  try {
    return resolveConfigLayers([
      DEFAULT_CONFIG,
      homeConfig,
      localConfig,
      envConfig(),
      cliConfig(options)
    ]);
  } catch (error) {
    throw new EthSightError("CONFIG_VALIDATION_ERROR", "Resolved configuration is invalid.", {
      suggestion: "Check URLs, chain IDs, numeric limits, and AI provider values.",
      cause: error
    });
  }
}
