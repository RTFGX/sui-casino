/// Public functions of the depositor pools (`casino::pool`): deposits,
/// withdrawals, settlement, affiliate commission and the few admin settings.
///
/// What the admin can do: open or close public deposits, name operator
/// addresses, lower or raise the absolute bet limit (never above bank / 10000),
/// resume bets after a halt and take protocol fees that are not owed to
/// affiliates. What the admin cannot do: take money from the bank, change the
/// 30% fee or the drawdown levels, or stop withdrawals.
module casino::lp;

use casino::casino::{Self, AdminCap, House};
use casino::pool::{Self, Pool};
use sui::clock;
use sui::coin::Coin;

// === Depositors ===

/// Asks to put `c` into the pool. It is executed at the next settlement, at the
/// share price of that moment, and is then locked for `lock_ms`.
public fun request_deposit<T>(house: &House, p: &mut Pool<T>, c: Coin<T>, ctx: &mut TxContext) {
    casino::assert_version(house);
    p.request_deposit(c, clock::borrow().timestamp_ms(), ctx);
}

/// Asks to take out `shares`. Executed at the next settlement; the shares win
/// and lose with the pool until then.
public fun request_withdraw<T>(house: &House, p: &mut Pool<T>, shares: u128, ctx: &mut TxContext) {
    casino::assert_version(house);
    p.request_withdraw(shares, clock::borrow().timestamp_ms(), ctx);
}

/// Collects the sender's executed request.
public fun claim<T>(house: &House, p: &mut Pool<T>, ctx: &mut TxContext) {
    casino::assert_version(house);
    p.claim(clock::borrow().timestamp_ms(), ctx);
}

/// Daily settlement. Anyone can run it once it is due.
public fun settle<T>(house: &House, p: &mut Pool<T>) {
    casino::assert_version(house);
    p.settle_due(clock::borrow().timestamp_ms());
}

// === Affiliates ===

/// Pays the sender's commission for bets in this coin from the protocol's money.
public fun claim_commission<T>(house: &House, p: &mut Pool<T>, ctx: &mut TxContext) {
    casino::assert_version(house);
    p.claim_commission(ctx);
}

/// (players, bets, wagered, won_by_players, claimable, claimed) for bets in this
/// coin; mode 0 = RevShare, 1 = turnover. Players are counted on House.
public fun affiliate_stats<T>(p: &Pool<T>, referrer: address, mode: u8): (u64, u64, u64, u64, u64, u64) {
    p.affiliate_stats(referrer, mode)
}

/// Adds money for affiliate commission, for example when fees do not cover it.
public fun top_up_protocol<T>(p: &mut Pool<T>, c: Coin<T>) { p.top_up_protocol(c); }

// === Admin ===

/// Epoch and lock are fixed for the life of the pool.
public fun create_pool<T>(_: &AdminCap, epoch_ms: u64, lock_ms: u64, min_bet: u64, max_bet: u64, ctx: &mut TxContext) {
    pool::create<T>(epoch_ms, lock_ms, min_bet, max_bet, ctx);
}

/// Closed in a new pool. Keep them closed until the legal check is done.
public fun set_public_deposits<T>(_: &AdminCap, p: &mut Pool<T>, open: bool, deposit_cap: u64) {
    p.set_public_deposits(open, deposit_cap);
}

public fun set_operator<T>(_: &AdminCap, p: &mut Pool<T>, owner: address, allowed: bool) {
    p.set_operator(owner, allowed);
}

public fun set_max_bet<T>(_: &AdminCap, p: &mut Pool<T>, max_bet: u64) { p.set_max_bet(max_bet); }

public fun resume_bets<T>(_: &AdminCap, p: &mut Pool<T>) { p.resume(); }

public fun take_protocol_fees<T>(_: &AdminCap, p: &mut Pool<T>, amount: u64, ctx: &mut TxContext): Coin<T> {
    p.take_protocol(amount, ctx)
}
