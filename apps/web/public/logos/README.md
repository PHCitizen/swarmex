# Token logos

Local assets keep the game independent of third-party image availability.

SOL and BNB are reserved assets, not rendered or preloaded by the game. UI that needs them can request `logos/sol.svg` or `logos/bnb.svg` relative to Vite's `BASE_URL`.

- `btc.svg`, `eth.svg`, `sol.svg`, `bnb.svg`: [cryptocurrency-icons](https://github.com/spothq/cryptocurrency-icons), CC0-1.0.
- `hbar.svg`: [Simple Icons v16.0.0](https://cdn.jsdelivr.net/npm/simple-icons@16.0.0/icons/hedera.svg), CC0-1.0. Original black mark; Coin Park uses a white medallion background for contrast.
- `sauce.png`: [Coinary SAUCE logo](https://coinary.net/saucerswap-sauce). PNG fallback because the SaucerSwap SVG endpoint blocks downloads.
- `coingecko.png`: official [CoinGecko 96px favicon](https://www.coingecko.com/favicon-96x96.png), used as the CoinGecko building badge.

Marks belong to their respective owners. Preserve their proportions and colors.
