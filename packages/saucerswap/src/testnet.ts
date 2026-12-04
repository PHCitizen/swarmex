// https://docs.saucerswap.finance/developers/contracts.md
// Reviewed pools from https://test-api.saucerswap.finance/v2/pools
export const testnet = {
  network: "testnet",
  mirror: "https://testnet.mirrornode.hedera.com/api/v1",
  factory: "0.0.1197038",
  quoter: "0.0.1390002",
  router: "0.0.1414040",
  explorer: "https://hashscan.io/testnet/transaction/",
  maxFeeHbar: 5,
  assets: [
    { symbol: "HBAR", id: "0.0.15058", decimals: 8, native: true },
    { symbol: "SAUCE", id: "0.0.1183558", decimals: 6, native: false },
    { symbol: "USDC", id: "0.0.5449", decimals: 6, native: false },
  ],
  pools: [
    { id: "0.0.2661057", token: "0.0.1183558", fee: 3000 },
    { id: "0.0.9283328", token: "0.0.5449", fee: 3000 },
  ],
} as const;
