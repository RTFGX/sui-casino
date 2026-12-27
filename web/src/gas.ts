import type { Transaction } from '@mysten/sui/transactions';

/** Lets the whole SUI balance pay for gas. SUI lies in a wallet in two places: coins and the address balance (where the
 *  faucet pays to). Gas selection takes only one of them, so a wallet with 0.1 + 0.3 SUI fails a budget of 0.3. It joins
 *  them when the transaction touches the gas coin, hence this split and merge of nothing. Call it before the bet:
 *  after a call with randomness only merges and transfers are allowed. */
export function joinSuiForGas(tx: Transaction) {
  const [zero] = tx.splitCoins(tx.gas, [0]);
  tx.mergeCoins(tx.gas, [zero]);
}
