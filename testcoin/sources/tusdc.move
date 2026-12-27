/// Play money for testnet: a coin that looks like USDC (6 decimals) and that
/// anyone can mint. Circle's own testnet USDC needs a captcha faucet. On mainnet
/// the pool is created with the real USDC type instead.
module testcoin::tusdc;

use sui::balance::Supply;
use sui::coin::{Self, Coin};
use sui::coin_registry;

/// 100 tUSDC per call.
const CLAIM: u64 = 100_000_000;
/// 1,000,000 tUSDC for the publisher, to fill the pool.
const INITIAL: u64 = 1_000_000_000_000;

public struct TUSDC has drop {}

public struct Faucet has key { id: UID, supply: Supply<TUSDC> }

#[allow(lint(self_transfer))]
fun init(witness: TUSDC, ctx: &mut TxContext) {
    let (currency, cap) = coin_registry::new_currency_with_otw(
        witness,
        6,
        b"tUSDC".to_string(),
        b"Test USDC (Sui Casino)".to_string(),
        b"Testnet play money without any value".to_string(),
        b"".to_string(),
        ctx,
    );
    let metadata = currency.finalize(ctx);
    transfer::public_transfer(metadata, ctx.sender());
    let mut supply = cap.treasury_into_supply();
    transfer::public_transfer(coin::from_balance(supply.increase_supply(INITIAL), ctx), ctx.sender());
    transfer::share_object(Faucet { id: object::new(ctx), supply });
}

public fun claim(f: &mut Faucet, ctx: &mut TxContext): Coin<TUSDC> {
    coin::from_balance(f.supply.increase_supply(CLAIM), ctx)
}
