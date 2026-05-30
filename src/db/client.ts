import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { v4 as uuidv4 } from "uuid";
import type { EthSightConfig } from "../types.js";
import { addSeconds } from "../utils/time.js";
import type { AddressLabelRow, Database, EnsCacheRow } from "./schema.js";
import { bufferToHex, hexToBuffer } from "./schema.js";

type Sql = ReturnType<typeof postgres>;

export async function createDatabase(config: EthSightConfig): Promise<Database> {
  if (config.databaseUrl) {
    try {
      const db = new PostgresDatabase(config.databaseUrl);
      await db.ensureSchema();
      return db;
    } catch (error) {
      if (config.debug) console.warn("Postgres unavailable, using in-memory cache.", error);
      return new MemoryDatabase();
    }
  }

  const sqlite = await tryCreateSqliteDatabase(config.sqlitePath);
  return sqlite ?? new MemoryDatabase();
}

class PostgresDatabase implements Database {
  readonly kind = "postgres" as const;
  private readonly sql: Sql;

  constructor(url: string) {
    this.sql = postgres(url, { max: 4, idle_timeout: 5, connect_timeout: 5 });
  }

  async ensureSchema(): Promise<void> {
    await this.sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`;
    await this.sql`CREATE TABLE IF NOT EXISTS rpc_cache (
      key text PRIMARY KEY,
      data jsonb NOT NULL,
      tags text[] NOT NULL DEFAULT '{}',
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL
    )`;
    await this.sql`CREATE INDEX IF NOT EXISTS rpc_cache_tags_gin ON rpc_cache USING gin(tags)`;
    await this.sql`CREATE INDEX IF NOT EXISTS rpc_cache_expires_at_idx ON rpc_cache(expires_at)`;
    await this.sql`CREATE TABLE IF NOT EXISTS ens_cache (
      name text PRIMARY KEY,
      resolved_address bytea,
      reverse_name text,
      resolved_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL
    )`;
    await this.sql`CREATE TABLE IF NOT EXISTS address_labels (
      address bytea PRIMARY KEY,
      labels text[] NOT NULL DEFAULT '{}',
      source text NOT NULL,
      risk_level text NOT NULL DEFAULT 'unknown' CHECK (risk_level IN ('low', 'medium', 'high', 'unknown')),
      metadata jsonb NOT NULL DEFAULT '{}',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`;
    await this.sql`CREATE INDEX IF NOT EXISTS address_labels_labels_gin ON address_labels USING gin(labels)`;
    await this.sql`CREATE TABLE IF NOT EXISTS transactions (
      hash bytea PRIMARY KEY,
      chain_id integer NOT NULL,
      block_number bigint,
      from_address bytea,
      to_address bytea,
      value numeric,
      gas_used bigint,
      status boolean,
      input_data bytea,
      logs jsonb NOT NULL DEFAULT '[]',
      fetched_at timestamptz NOT NULL DEFAULT now()
    )`;
    await this.sql`CREATE INDEX IF NOT EXISTS transactions_from_chain_idx ON transactions(from_address, chain_id)`;
    await this.sql`CREATE INDEX IF NOT EXISTS transactions_to_chain_idx ON transactions(to_address, chain_id)`;
    await this.sql`CREATE TABLE IF NOT EXISTS reports (
      id uuid PRIMARY KEY,
      subject_address bytea,
      chain_id integer NOT NULL,
      input_text text NOT NULL,
      report_json jsonb NOT NULL,
      risk_score integer NOT NULL,
      risk_level text NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'unknown')),
      generated_at timestamptz NOT NULL DEFAULT now()
    )`;
    await this.sql`CREATE INDEX IF NOT EXISTS reports_subject_chain_idx ON reports(subject_address, chain_id)`;
    await this.sql`CREATE TABLE IF NOT EXISTS heuristic_runs (
      id uuid PRIMARY KEY,
      report_id uuid REFERENCES reports(id) ON DELETE CASCADE,
      rule_id text NOT NULL,
      triggered boolean NOT NULL,
      severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
      confidence numeric NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
      evidence jsonb NOT NULL DEFAULT '[]',
      evaluated_at timestamptz NOT NULL DEFAULT now()
    )`;
  }

  async getRpcCache<T = unknown>(key: string): Promise<T | null> {
    const rows = await this.sql`SELECT data FROM rpc_cache WHERE key = ${key} AND expires_at > now() LIMIT 1`;
    return (rows[0]?.data as T | undefined) ?? null;
  }

  async setRpcCache(key: string, data: unknown, tags: string[], ttlSeconds: number): Promise<void> {
    const expiresAt = addSeconds(new Date(), ttlSeconds);
    await this.sql`INSERT INTO rpc_cache (key, data, tags, expires_at)
      VALUES (${key}, ${this.sql.json(jsonValue(data) as any)}, ${tags}, ${expiresAt})
      ON CONFLICT (key) DO UPDATE SET
        data = EXCLUDED.data,
        tags = EXCLUDED.tags,
        created_at = now(),
        expires_at = EXCLUDED.expires_at`;
  }

  async invalidateCacheByTag(tag: string): Promise<number> {
    const rows = await this.sql`DELETE FROM rpc_cache WHERE ${tag} = ANY(tags) RETURNING key`;
    return rows.count;
  }

  async getEnsCache(name: string): Promise<EnsCacheRow | null> {
    const rows = await this.sql`SELECT name, resolved_address, reverse_name, resolved_at, expires_at
      FROM ens_cache WHERE name = ${name} AND expires_at > now() LIMIT 1`;
    const row = rows[0];
    if (!row) return null;
    return {
      name: row.name,
      resolvedAddress: bufferToHex(row.resolved_address),
      reverseName: row.reverse_name,
      resolvedAt: new Date(row.resolved_at).toISOString(),
      expiresAt: new Date(row.expires_at).toISOString()
    };
  }

  async setEnsCache(name: string, address: string | null, reverseName: string | null, ttlSeconds: number): Promise<void> {
    await this.sql`INSERT INTO ens_cache (name, resolved_address, reverse_name, expires_at)
      VALUES (${name}, ${hexToBuffer(address)}, ${reverseName}, ${addSeconds(new Date(), ttlSeconds)})
      ON CONFLICT (name) DO UPDATE SET
        resolved_address = EXCLUDED.resolved_address,
        reverse_name = EXCLUDED.reverse_name,
        resolved_at = now(),
        expires_at = EXCLUDED.expires_at`;
  }

  async getLabel(address: string): Promise<AddressLabelRow | null> {
    const rows = await this.sql`SELECT address, labels, source, risk_level, metadata, created_at, updated_at
      FROM address_labels WHERE address = ${hexToBuffer(address)} LIMIT 1`;
    const row = rows[0];
    if (!row) return null;
    return {
      address: bufferToHex(row.address) ?? address,
      labels: row.labels ?? [],
      source: row.source,
      riskLevel: row.risk_level,
      metadata: row.metadata ?? {},
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString()
    };
  }

  async upsertLabel(label: AddressLabelRow): Promise<void> {
    await this.sql`INSERT INTO address_labels (address, labels, source, risk_level, metadata)
      VALUES (${hexToBuffer(label.address)}, ${label.labels}, ${label.source}, ${label.riskLevel}, ${this.sql.json(jsonValue(label.metadata) as any)})
      ON CONFLICT (address) DO UPDATE SET
        labels = EXCLUDED.labels,
        source = EXCLUDED.source,
        risk_level = EXCLUDED.risk_level,
        metadata = EXCLUDED.metadata,
        updated_at = now()`;
  }

  async listLabels(): Promise<AddressLabelRow[]> {
    const rows = await this.sql`SELECT address, labels, source, risk_level, metadata, created_at, updated_at FROM address_labels`;
    return rows.map((row) => ({
      address: bufferToHex(row.address) ?? "0x",
      labels: row.labels ?? [],
      source: row.source,
      riskLevel: row.risk_level,
      metadata: row.metadata ?? {},
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString()
    }));
  }

  async insertTransaction(transaction: Parameters<Database["insertTransaction"]>[0]): Promise<void> {
    await this.sql`INSERT INTO transactions (hash, chain_id, block_number, from_address, to_address, value, gas_used, status, input_data, logs)
      VALUES (
        ${hexToBuffer(transaction.hash)},
        ${transaction.chainId},
        ${transaction.blockNumber ?? null},
        ${hexToBuffer(transaction.from)},
        ${hexToBuffer(transaction.to)},
        ${transaction.value ?? null},
        ${transaction.gasUsed ?? null},
        ${transaction.status ?? null},
        ${hexToBuffer(transaction.inputData)},
        ${this.sql.json(jsonValue(transaction.logs ?? []) as any)}
      )
      ON CONFLICT (hash) DO UPDATE SET
        chain_id = EXCLUDED.chain_id,
        block_number = EXCLUDED.block_number,
        from_address = EXCLUDED.from_address,
        to_address = EXCLUDED.to_address,
        value = EXCLUDED.value,
        gas_used = EXCLUDED.gas_used,
        status = EXCLUDED.status,
        input_data = EXCLUDED.input_data,
        logs = EXCLUDED.logs,
        fetched_at = now()`;
  }

  async insertReport(report: Parameters<Database["insertReport"]>[0]): Promise<void> {
    await this.sql`INSERT INTO reports (id, subject_address, chain_id, input_text, report_json, risk_score, risk_level)
      VALUES (${report.id}, ${hexToBuffer(report.subjectAddress)}, ${report.chainId}, ${report.inputText}, ${this.sql.json(jsonValue(report.reportJson) as any)}, ${report.riskScore}, ${report.riskLevel})`;
  }

  async insertHeuristicRuns(reportId: string, runs: Parameters<Database["insertHeuristicRuns"]>[1]): Promise<void> {
    if (runs.length === 0) return;
    await Promise.all(runs.map((run) => this.sql`INSERT INTO heuristic_runs
      (id, report_id, rule_id, triggered, severity, confidence, evidence)
      VALUES (${run.id}, ${reportId}, ${run.ruleId}, ${run.triggered}, ${run.severity}, ${run.confidence}, ${this.sql.json(jsonValue(run.evidence) as any)})`));
  }

  async close(): Promise<void> {
    await this.sql.end({ timeout: 1 });
  }
}

async function tryCreateSqliteDatabase(sqlitePath?: string): Promise<Database | null> {
  try {
    const mod = await import("better-sqlite3");
    const DatabaseCtor = mod.default;
    const dbPath = sqlitePath ?? path.join(process.cwd(), ".ethsight-cache.sqlite");
    const dir = path.dirname(dbPath);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    return new SqliteDatabase(new DatabaseCtor(dbPath));
  } catch {
    return null;
  }
}

class SqliteDatabase implements Database {
  readonly kind = "sqlite" as const;

  constructor(private readonly db: any) {
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rpc_cache (key TEXT PRIMARY KEY, data TEXT NOT NULL, tags TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS ens_cache (name TEXT PRIMARY KEY, resolved_address TEXT, reverse_name TEXT, resolved_at TEXT NOT NULL, expires_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS address_labels (address TEXT PRIMARY KEY, labels TEXT NOT NULL, source TEXT NOT NULL, risk_level TEXT NOT NULL, metadata TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS transactions (hash TEXT PRIMARY KEY, chain_id INTEGER NOT NULL, block_number INTEGER, from_address TEXT, to_address TEXT, value TEXT, gas_used TEXT, status INTEGER, input_data TEXT, logs TEXT NOT NULL, fetched_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, subject_address TEXT, chain_id INTEGER NOT NULL, input_text TEXT NOT NULL, report_json TEXT NOT NULL, risk_score INTEGER NOT NULL, risk_level TEXT NOT NULL, generated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS heuristic_runs (id TEXT PRIMARY KEY, report_id TEXT NOT NULL, rule_id TEXT NOT NULL, triggered INTEGER NOT NULL, severity TEXT NOT NULL, confidence REAL NOT NULL, evidence TEXT NOT NULL, evaluated_at TEXT NOT NULL);
    `);
  }

  async getRpcCache<T = unknown>(key: string): Promise<T | null> {
    const row = this.db.prepare("SELECT data FROM rpc_cache WHERE key = ? AND expires_at > ?").get(key, new Date().toISOString());
    return row ? JSON.parse(row.data) as T : null;
  }

  async setRpcCache(key: string, data: unknown, tags: string[], ttlSeconds: number): Promise<void> {
    this.db.prepare("INSERT OR REPLACE INTO rpc_cache (key, data, tags, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
      .run(key, JSON.stringify(data), JSON.stringify(tags), new Date().toISOString(), addSeconds(new Date(), ttlSeconds).toISOString());
  }

  async invalidateCacheByTag(tag: string): Promise<number> {
    const rows = this.db.prepare("SELECT key, tags FROM rpc_cache").all() as Array<{ key: string; tags: string }>;
    const keys = rows.filter((row) => JSON.parse(row.tags).includes(tag)).map((row) => row.key);
    const stmt = this.db.prepare("DELETE FROM rpc_cache WHERE key = ?");
    keys.forEach((key) => stmt.run(key));
    return keys.length;
  }

  async getEnsCache(name: string): Promise<EnsCacheRow | null> {
    const row = this.db.prepare("SELECT * FROM ens_cache WHERE name = ? AND expires_at > ?").get(name, new Date().toISOString());
    if (!row) return null;
    return { name: row.name, resolvedAddress: row.resolved_address, reverseName: row.reverse_name, resolvedAt: row.resolved_at, expiresAt: row.expires_at };
  }

  async setEnsCache(name: string, address: string | null, reverseName: string | null, ttlSeconds: number): Promise<void> {
    this.db.prepare("INSERT OR REPLACE INTO ens_cache (name, resolved_address, reverse_name, resolved_at, expires_at) VALUES (?, ?, ?, ?, ?)")
      .run(name, address, reverseName, new Date().toISOString(), addSeconds(new Date(), ttlSeconds).toISOString());
  }

  async getLabel(address: string): Promise<AddressLabelRow | null> {
    const row = this.db.prepare("SELECT * FROM address_labels WHERE lower(address) = lower(?)").get(address);
    return row ? deserializeLabel(row) : null;
  }

  async upsertLabel(label: AddressLabelRow): Promise<void> {
    const now = new Date().toISOString();
    this.db.prepare("INSERT OR REPLACE INTO address_labels (address, labels, source, risk_level, metadata, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(label.address, JSON.stringify(label.labels), label.source, label.riskLevel, JSON.stringify(label.metadata), label.createdAt ?? now, now);
  }

  async listLabels(): Promise<AddressLabelRow[]> {
    return (this.db.prepare("SELECT * FROM address_labels").all() as any[]).map(deserializeLabel);
  }

  async insertTransaction(transaction: Parameters<Database["insertTransaction"]>[0]): Promise<void> {
    this.db.prepare("INSERT OR REPLACE INTO transactions (hash, chain_id, block_number, from_address, to_address, value, gas_used, status, input_data, logs, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(transaction.hash, transaction.chainId, transaction.blockNumber ?? null, transaction.from ?? null, transaction.to ?? null, transaction.value ?? null, transaction.gasUsed ?? null, transaction.status === undefined ? null : Number(transaction.status), transaction.inputData ?? null, JSON.stringify(transaction.logs ?? []), new Date().toISOString());
  }

  async insertReport(report: Parameters<Database["insertReport"]>[0]): Promise<void> {
    this.db.prepare("INSERT INTO reports (id, subject_address, chain_id, input_text, report_json, risk_score, risk_level, generated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(report.id, report.subjectAddress ?? null, report.chainId, report.inputText, JSON.stringify(report.reportJson), report.riskScore, report.riskLevel, new Date().toISOString());
  }

  async insertHeuristicRuns(reportId: string, runs: Parameters<Database["insertHeuristicRuns"]>[1]): Promise<void> {
    const stmt = this.db.prepare("INSERT INTO heuristic_runs (id, report_id, rule_id, triggered, severity, confidence, evidence, evaluated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    runs.forEach((run) => stmt.run(run.id, reportId, run.ruleId, Number(run.triggered), run.severity, run.confidence, JSON.stringify(run.evidence), new Date().toISOString()));
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

function deserializeLabel(row: any): AddressLabelRow {
  return {
    address: row.address,
    labels: JSON.parse(row.labels ?? "[]"),
    source: row.source,
    riskLevel: row.risk_level,
    metadata: JSON.parse(row.metadata ?? "{}"),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

class MemoryDatabase implements Database {
  readonly kind = "memory" as const;
  private readonly cache = new Map<string, { data: unknown; tags: string[]; expiresAt: number }>();
  private readonly ens = new Map<string, EnsCacheRow>();
  private readonly labels = new Map<string, AddressLabelRow>();

  async getRpcCache<T = unknown>(key: string): Promise<T | null> {
    const entry = this.cache.get(key);
    if (!entry || entry.expiresAt <= Date.now()) return null;
    return entry.data as T;
  }

  async setRpcCache(key: string, data: unknown, tags: string[], ttlSeconds: number): Promise<void> {
    this.cache.set(key, { data, tags, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async invalidateCacheByTag(tag: string): Promise<number> {
    let count = 0;
    for (const [key, entry] of this.cache.entries()) {
      if (entry.tags.includes(tag)) {
        this.cache.delete(key);
        count += 1;
      }
    }
    return count;
  }

  async getEnsCache(name: string): Promise<EnsCacheRow | null> {
    const row = this.ens.get(name);
    if (!row || new Date(row.expiresAt).getTime() <= Date.now()) return null;
    return row;
  }

  async setEnsCache(name: string, address: string | null, reverseName: string | null, ttlSeconds: number): Promise<void> {
    const now = new Date();
    this.ens.set(name, {
      name,
      resolvedAddress: address,
      reverseName,
      resolvedAt: now.toISOString(),
      expiresAt: addSeconds(now, ttlSeconds).toISOString()
    });
  }

  async getLabel(address: string): Promise<AddressLabelRow | null> {
    return this.labels.get(address.toLowerCase()) ?? null;
  }

  async upsertLabel(label: AddressLabelRow): Promise<void> {
    this.labels.set(label.address.toLowerCase(), label);
  }

  async listLabels(): Promise<AddressLabelRow[]> {
    return [...this.labels.values()];
  }

  async insertTransaction(): Promise<void> {}
  async insertReport(): Promise<void> {}
  async insertHeuristicRuns(): Promise<void> {}
  async close(): Promise<void> {}
}

export function newRunId(): string {
  return uuidv4();
}

function jsonValue(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (_key, inner) => (typeof inner === "bigint" ? inner.toString() : inner)));
}
