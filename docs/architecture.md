# Architecture

ethSIGHT is a terminal-first TypeScript CLI. There is no web server, authentication layer, wallet connector, or signing flow.

## Modules

- `src/cli.ts` registers commands and global flags with `cac`.
- `src/config.ts` resolves defaults, home config, local config, environment variables, and CLI flags.
- `src/db` stores RPC cache entries, ENS resolutions, labels, transactions, reports, and heuristic audit runs.
- `src/core` contains provider failover, ENS resolution, wallet profiling, transaction inspection, Safe detection, tracing, approvals, reports, and risk scoring.
- `src/rules` contains one heuristic rule per file.
- `src/integrations` contains Safe, Etherscan, Blockscout, CoinGecko, OpenAI, and Anthropic clients.
- `src/output` renders terminal, JSON, CSV, and HTML output.

## Provider Pool

The provider pool wraps viem public clients configured with HTTP batching. Each provider has a token bucket rate limit and a circuit breaker. After five consecutive failures, the circuit opens. After thirty seconds it becomes half-open and a successful request closes it again.

## Rule Engine

Rules are data-driven modules with stable identifiers, severity, dependency declarations, and async evaluators. The engine executes dependency-free rules in parallel, then dependent rules in topological groups. Triggered rules contribute weighted risk points, capped at one hundred, with time decay for older evidence.

## Caching

PostgreSQL is a persistent cache and audit trail, not application state. RPC and ENS reads are cached with expiration timestamps and tags. Cache entries can be invalidated by tag. If no Postgres URL is configured, ethSIGHT attempts a local SQLite fallback.

## AI Grounding

AI mode receives only the structured JSON report. It does not receive raw RPC data. The system prompt forbids certainty inflation, unsupported accusations, invented facts, and private-key guidance. A post-flight filter redacts accusatory language and appends a moderation warning.

## Approval Coverage

ERC20 approvals are discovered from historical `Approval(owner, spender, value)` logs and then verified with a live `allowance(owner, spender)` contract read. Permit2 coverage uses Uniswap Permit2 `Approval` and `Permit` events and verifies current `allowance(owner, token, spender)` state from the Permit2 contract. Ethereum mainnet discovery uses Blockscout's public logs API when no Etherscan API key is configured. If `ETHERSCAN_API_KEY` is available, Etherscan API V2 is used as the indexed source. Most public RPC endpoints restrict wide `eth_getLogs` scans, so chains without either source report explicit coverage limitations.
