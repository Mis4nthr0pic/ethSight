# Report Schema

Reports are JSON objects with:

- `id`: UUID report identifier.
- `tool`: `ethSIGHT`.
- `version`: package version.
- `input`: original user input.
- `network`: network name and chain ID.
- `target`: resolved address and ENS metadata.
- `profile`: wallet balance, nonce, wallet type, activity window, token exposure, and links.
- `risk`: numeric score, qualitative level, triggered reasons, heuristic results, and limitations.
- `approvals`: ERC20 approval findings when available.
- `safe`: Safe account information when detected.
- `counterpartyLabels`: label records for observed counterparties where available.
- `transactions`: sampled recent activity where available.
- `generatedAt`: ISO timestamp.
- `limitations`: report-wide limitations.

All values are heuristic and may be incomplete if the RPC, indexed log APIs such as Blockscout or Etherscan, Safe API, or CoinGecko API is unavailable.
