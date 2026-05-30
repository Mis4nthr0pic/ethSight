# ethSIGHT

ethSIGHT is a terminal-first npm CLI for read-only Ethereum investigation. It analyzes wallets, ENS names, Safe smart accounts, ERC20 approvals, transactions, and value flows, then produces structured security-oriented reports for human review.

It never asks for private keys and never signs transactions. It does not claim that a wallet is malicious. Every report includes uncertainty markers and limitations.

## Install

```bash
npm install -g ethsight
```

For local development:

```bash
npm install
npm run build
npm run dev -- config
```

## Docker

```bash
cp .env.example .env
docker compose up --build
```

The compose file starts PostgreSQL 16 Alpine and runs ethSIGHT with `ETHSIGHT_DATABASE_URL` pointed at the database service. Reports can be written into `./reports`.

## Quick Start

```bash
ethsight config
ethsight ens vitalik.eth
ethsight analyze vitalik.eth
ethsight analyze 0x00000000219ab540356cBB839Cbe05303d7705Fa --json
ethsight tx 0xTRANSACTION_HASH
ethsight safe safe-name.eth
ethsight approvals vitalik.eth
ethsight trace vitalik.eth --depth 2
ethsight batch ./addresses.txt --csv --out reports/batch.csv
ethsight explain reports/report.json
```

## Commands

- `analyze <target>`: Full wallet profile, risk assessment, approvals, Safe detection, and links.
- `resolve <target>` / `ens <name>`: Resolve an ENS name or address to a checksummed Ethereum address.
- `safe <target>`: Safe threshold, owners, recent multisig activity, transfers, pending transactions, and links.
- `tx <hash>`: Transaction details, receipt status, method selector, decoded local signature, logs, token transfer hints, and explorer link.
- `trace <target>`: Breadth-first ETH and ERC20 flow tracing with a terminal tree and nested JSON.
- `compare <a> <b>`: Shared counterparties and possible shared funding sources. Addresses and ENS names are accepted.
- `watch <target>`: Polls for new transaction count changes at a configurable interval.
- `approvals <target>`: Audits ERC20 Approval events and current allowances.
- `batch <file>`: Analyzes one address per line and exports JSON or CSV.
- `timeline <target>`: Chronological activity periods.
- `graph <target>`: Exports GEXF XML for Gephi or Graphistry.
- `explain <report.json>`: Optional AI summary of a previously generated report.
- `config`: Prints the fully resolved configuration.

Global flags:

- `--network <name>`
- `--chain-id <id>`
- `--json`
- `--csv`
- `--out <path>`
- `--debug`
- `--no-cache`
- `--rpc-url <url>`

## Environment Variables

| Variable | Purpose |
| --- | --- |
| `ETHSIGHT_RPC_URL` | Primary Ethereum RPC URL |
| `ETHSIGHT_FALLBACK_RPC_URLS` | Comma-separated fallback RPC URLs |
| `ETHSIGHT_NETWORK` | Network name, default `mainnet` |
| `ETHSIGHT_CHAIN_ID` | Chain ID, default `1` |
| `ETHSIGHT_DATABASE_URL` | Postgres connection string |
| `ETHSIGHT_CACHE_TTL_SECONDS` | RPC cache TTL, default `3600` |
| `ETHSIGHT_AI_PROVIDER` | `none`, `openai`, or `anthropic` |
| `ETHSIGHT_AI_MODEL` | Optional AI model override |
| `ETHSIGHT_MAX_TRACE_DEPTH` | Trace depth, capped at `5` |
| `ETHSIGHT_RATE_LIMIT_RPS` | Requests per second per provider |
| `ETHERSCAN_API_KEY` | Optional Etherscan API V2 key for historical transaction indexing and alternate approval log discovery |
| `COINGECKO_API_KEY` | Optional CoinGecko API key |
| `OPENAI_API_KEY` | Required for OpenAI AI mode |
| `ANTHROPIC_API_KEY` | Required for Anthropic AI mode |

## JSON Output Example

```json
{
  "tool": "ethSIGHT",
  "version": "0.1.0",
  "target": {
    "address": "0x00000000219ab540356cBB839Cbe05303d7705Fa",
    "inputType": "address"
  },
  "risk": {
    "score": 0,
    "level": "unknown",
    "triggeredReasons": [],
    "limitations": ["Signals are heuristic and require manual verification."]
  }
}
```

## Safe Support

ethSIGHT first reads Safe contract state directly through RPC using standard Safe view functions. If that fails, it falls back to the Safe Transaction Service API.

## ENS Support

ENS names are normalized with viem. Successful resolutions and reverse lookups are cached for twenty-four hours.

## Approval Coverage

The `approvals` command checks active ERC20 allowances and Permit2 allowances. On Ethereum mainnet, ethSIGHT uses Blockscout's public logs API by default to discover historical Approval and Permit2 events, then verifies each candidate with live on-chain allowance reads. If `ETHERSCAN_API_KEY` is configured, Etherscan API V2 is used as the indexed log source instead. On chains without a configured public log API, ethSIGHT returns explicit coverage limitations instead of treating missing indexer data as proof that no approvals exist.

## Risk Engine

Rules are composable files under `src/rules`. Each rule returns severity, confidence, evidence, and limitations. Scores are weighted by severity, confidence, and recency, capped at one hundred.

## AI Mode

AI summarization is optional. The `explain` command reads a generated JSON report and sends only that structured report to the selected AI provider. The prompt requires uncertainty markers and forbids unsupported accusations.

## Roadmap

- Broader L2 network support.
- More token standards and NFT approvals.
- Richer trace visualizations.
- More rule packs, while keeping v0.1.0 free of a plugin system.

## Contributing

Keep the tool read-only, avoid defamatory labels, preserve uncertainty language, and add tests for new behavior. Use viem, cac, picocolors, nanospinner, zod, vitest, tsup, and tsx for consistency.
