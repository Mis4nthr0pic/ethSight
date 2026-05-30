import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAddress } from "viem";
import { AddressLabelSchema, type AddressLabel } from "../types.js";
import type { Database } from "./schema.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function resolveDataFile(name: string): string {
  const candidates = [
    process.env.ETHSIGHT_DATA_DIR ? path.join(process.env.ETHSIGHT_DATA_DIR, name) : undefined,
    path.resolve(process.cwd(), "data", name),
    path.resolve(__dirname, "../../data", name),
    path.resolve(__dirname, "../data", name)
  ].filter((value): value is string => Boolean(value));
  const found = candidates.find((candidate) => existsSync(candidate));
  return found ?? candidates[0];
}

export function loadDefaultLabels(): AddressLabel[] {
  const filePath = resolveDataFile("known-labels.json");
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as unknown[];
  return raw.map((item) => {
    const parsed = AddressLabelSchema.parse(item);
    return { ...parsed, address: getAddress(parsed.address) };
  });
}

export function loadRiskyAddresses(): string[] {
  const filePath = resolveDataFile("known-risky-addresses.json");
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as string[];
  return raw.map((address) => getAddress(address));
}

export async function seedDefaultLabels(db: Database): Promise<void> {
  await Promise.all(loadDefaultLabels().map((label) => db.upsertLabel(label)));
}

export async function labelsForAddresses(db: Database, addresses: string[]): Promise<AddressLabel[]> {
  const labels = await Promise.all(addresses.map((address) => db.getLabel(address)));
  return labels.filter((label): label is AddressLabel => Boolean(label));
}
