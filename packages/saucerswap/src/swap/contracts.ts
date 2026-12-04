import { Interface } from "ethers";

// Reviewed fragments, not generic Uniswap native-payment assumptions.
// Official interfaces: ISwapRouter, IQuoterV2, IMulticall, IPeripheryPayments
// https://github.com/saucerswaplabs/saucerswaplabs-v2-periphery/tree/master/contracts/interfaces
export const router = new Interface([
  "function exactInput((bytes path,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum) params) payable returns (uint256 amountOut)",
  "function exactOutput((bytes path,address recipient,uint256 deadline,uint256 amountOut,uint256 amountInMaximum) params) payable returns (uint256 amountIn)",
  "function multicall(bytes[] data) payable returns (bytes[] results)",
  "function refundETH() payable",
  "function unwrapWHBAR(uint256 amountMinimum,address recipient) payable",
]);

export const quoter = new Interface([
  "function quoteExactInput(bytes path,uint256 amountIn) returns (uint256 amountOut,uint160[] sqrtPriceX96AfterList,uint32[] initializedTicksCrossedList,uint256 gasEstimate)",
  "function quoteExactOutput(bytes path,uint256 amountOut) returns (uint256 amountIn,uint160[] sqrtPriceX96AfterList,uint32[] initializedTicksCrossedList,uint256 gasEstimate)",
]);

export const factory = new Interface([
  "function getPool(address tokenA,address tokenB,uint24 fee) view returns (address pool)",
]);
