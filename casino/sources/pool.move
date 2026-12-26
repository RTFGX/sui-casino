/// Depositor pool (LP bank), one shared object per coin. Every bet in a coin is
/// played against the pool of that coin: lost bets raise the value of a share,
/// wins lower it.
///
/// - Shares are internal and cannot be transferred. The operator holds its own
///   money here through the same shares, with the same lock and the same exit.
/// - Once per epoch (24 h) `settle` runs. It first takes the protocol fee, 30%
///   of the profit above the high-water mark of the share price, and then
///   executes all deposits and withdrawals requested during the epoch at one
///   price. Below the mark the protocol earns nothing.
/// - Requests are aggregated, so a settlement costs the same for 1 or 10,000
///   depositors. Each depositor collects their part with `claim`.
/// - Affiliates are paid from the protocol's money, never from the bank.
/// - Money leaves the bank in three ways only: payouts of bets, the protocol
///   fee and executed withdrawals of depositors. There is no admin withdrawal.
///
/// Drawdown protection compares the bank with its peak since the previous
/// settlement (a window of 24 to 48 hours). From 3% down all limits are halved,
/// from 10% down bets stop until the admin resumes them. Withdrawals never stop.
///
/// This module keeps the books. The public functions are in `casino::lp`.
module casino::pool;

use casino::affiliate;
use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::event;
use sui::table::{Self, Table};
use sui::vec_set::{Self, VecSet};

const EBetTooSmall: u64 = 200;
const EBetTooLarge: u64 = 201;
const EHalted: u64 = 202;
const EBadStake: u64 = 203;
const EPayoutOverCap: u64 = 204;
const EDepositsClosed: u64 = 205;
const EDepositTooSmall: u64 = 206;
const EPendingRequest: u64 = 207;
const ENoShares: u64 = 208;
const ELocked: u64 = 209;
const ETooEarly: u64 = 210;
const ECapReached: u64 = 211;
const EShareLimit: u64 = 212;
const EReserved: u64 = 213;
const ENothingToClaim: u64 = 214;
const EBadParams: u64 = 215;

// The rules below are constants on purpose: the admin cannot change them.

/// Protocol share of the profit above the high-water mark.
const FEE_BPS: u64 = 3000;
/// A (base) bet is at most bank / 10000. For slots this keeps the RTP (see
/// tools/slots); for table games it limits a win to 1% of the bank.
const BET_DIVISOR: u64 = 10_000;
/// A round pays at most 10% of the bank (reached by slots only).
const PAYOUT_DIVISOR: u64 = 10;
/// Limits are halved when the bank is 3% below its peak, bets stop at 10%.
const TIGHTEN_AT_PCT: u64 = 97;
const HALT_AT_PCT: u64 = 90;
/// A public depositor may hold at most a fifth of the pool.
const MAX_HOLDER_DIVISOR: u64 = 5;
/// Smallest deposit, in minimum bets.
const MIN_DEPOSIT_BETS: u64 = 100;

/// Shares minted per coin unit in an empty pool. The large factor makes it
/// pointless to inflate the share price against the next depositor.
const INITIAL_SHARES: u128 = 1_000_000;
const PRICE_SCALE: u128 = 1_000_000_000_000_000_000;

public struct Pool<phantom T> has key {
    id: UID,
    /// Money of the depositors. All bets are paid from here.
    bank: Balance<T>,
    /// Protocol fees, not part of the bank. Pays the affiliates.
    protocol: Balance<T>,
    /// Requested deposits, waiting for the settlement. Not at risk yet.
    incoming: Balance<T>,
    /// Executed withdrawals, waiting to be collected.
    outgoing: Balance<T>,
    shares: u128,
    /// Shares requested for withdrawal. They stay at risk until the settlement.
    leaving: u128,
    /// High-water mark: highest share price after fees, x PRICE_SCALE.
    hwm: u128,
    peak_before: u64,
    peak_now: u64,
    halted: bool,
    epoch: u64,
    next_settle_ms: u64,
    epoch_ms: u64,
    lock_ms: u64,
    epochs: Table<u64, Epoch>,
    positions: Table<address, Position>,
    /// Addresses of the operator. They may deposit while public deposits are
    /// closed and have no share limit; every other rule applies to them too.
    operators: VecSet<address>,
    public_deposits: bool,
    /// Public deposits stop at this pool size.
    deposit_cap: u64,
    min_bet: u64,
    max_bet: u64,
    bets: u64,
    wagered: u64,
    paid_out: u64,
    fees: u64,
    /// Commission owed to affiliates (claimable right now, all of them).
    affiliates_owed: u64,
}

/// One settlement. `equity` / `shares` is the price after the fee, at which all
/// requests of the epoch were executed.
public struct Epoch has copy, store, drop {
    time_ms: u64,
    equity: u64,
    shares: u128,
    fee: u64,
    deposited: u64,
    minted: u128,
    withdrawn: u64,
    burned: u128,
}

public struct Position has store {
    shares: u128,
    unlock_ms: u64,
    /// Open request (one at a time): a deposit or shares to withdraw.
    pending_deposit: u64,
    pending_shares: u128,
    pending_epoch: u64,
    /// Totals for the depositor's own result.
    deposited: u64,
    withdrawn: u64,
}

/// A bet that was taken and must be settled in the same transaction. It has no
/// abilities, so a game cannot forget to close it.
public struct Round<phantom T> { stake: u64, cap: u64, edge_bps: u64 }

public struct PoolCreated<phantom T> has copy, drop { pool: ID, epoch_ms: u64, lock_ms: u64 }
/// Every bet and the bank after it.
public struct RoundClosed<phantom T> has copy, drop { player: address, stake: u64, payout: u64, bank: u64 }
public struct BetsHalted<phantom T> has copy, drop { bank: u64, peak: u64 }
public struct BetsResumed<phantom T> has copy, drop { bank: u64 }
public struct DepositRequested<phantom T> has copy, drop { owner: address, amount: u64, epoch: u64 }
public struct WithdrawRequested<phantom T> has copy, drop { owner: address, shares: u128, epoch: u64 }
public struct Settled<phantom T> has copy, drop { epoch: u64, equity: u64, shares: u128, fee: u64, deposited: u64, withdrawn: u64 }
public struct WithdrawPaid<phantom T> has copy, drop { owner: address, amount: u64 }
public struct ProtocolPaid<phantom T> has copy, drop { amount: u64 }
public struct DepositRules<phantom T> has copy, drop { public_deposits: bool, deposit_cap: u64 }
public struct OperatorSet<phantom T> has copy, drop { owner: address, allowed: bool }

public(package) fun create<T>(epoch_ms: u64, lock_ms: u64, min_bet: u64, max_bet: u64, ctx: &mut TxContext) {
    assert!(epoch_ms > 0 && min_bet > 0 && max_bet >= min_bet, EBadParams);
    let p = Pool<T> {
        id: object::new(ctx),
        bank: balance::zero(),
        protocol: balance::zero(),
        incoming: balance::zero(),
        outgoing: balance::zero(),
        shares: 0,
        leaving: 0,
        hwm: PRICE_SCALE / INITIAL_SHARES,
        peak_before: 0,
        peak_now: 0,
        halted: false,
        epoch: 0,
        next_settle_ms: 0,
        epoch_ms,
        lock_ms,
        epochs: table::new(ctx),
        positions: table::new(ctx),
        operators: vec_set::empty(),
        public_deposits: false,
        deposit_cap: 0,
        min_bet,
        max_bet,
        bets: 0,
        wagered: 0,
        paid_out: 0,
        fees: 0,
        affiliates_owed: 0,
    };
    event::emit(PoolCreated<T> { pool: object::id(&p), epoch_ms, lock_ms });
    transfer::share_object(p);
}

// === Bets ===

/// Takes a bet into the bank. `units` is the price of the round in base bets (1,
/// or 100 for a bonus buy); the limits apply to the base bet. All limits are
/// fixed here, before randomness is drawn.
public(package) fun open<T>(p: &mut Pool<T>, bet: Coin<T>, units: u64, edge_bps: u64): Round<T> {
    assert!(!p.halted, EHalted);
    let stake = bet.value();
    let base = stake / units;
    assert!(base * units == stake, EBadStake);
    assert!(base >= p.min_bet, EBetTooSmall);
    // Done on every bet, not after a loss, so that a losing bet costs no extra gas.
    p.peak_now = p.peak_now.max(p.bank.value());
    let (max_base, cap) = p.limits();
    assert!(base <= max_base, EBetTooLarge);
    p.bank.join(bet.into_balance());
    Round { stake, cap, edge_bps }
}

/// Most a round may pay out.
public(package) fun round_cap<T>(r: &Round<T>): u64 { r.cap }

/// Pays the player and books the round. `registry` is the UID of House, where
/// the affiliate bindings are.
///
/// A losing round must never cost more gas than a winning one, or a gas budget
/// could abort only the losses. Everything here except the payout and the halt
/// check (both on wins) is the same for the two.
#[allow(lint(self_transfer))]
public(package) fun close<T>(p: &mut Pool<T>, registry: &UID, r: Round<T>, payout: u64, ctx: &mut TxContext) {
    let Round { stake, cap, edge_bps } = r;
    assert!(payout <= cap, EPayoutOverCap);
    let player = ctx.sender();
    p.bets = p.bets + 1;
    p.wagered = p.wagered + stake;
    let (owed_before, owed_after) = affiliate::record(registry, &mut p.id, player, stake, payout, edge_bps);
    p.affiliates_owed = p.affiliates_owed + owed_after - owed_before;
    if (payout > 0) {
        p.paid_out = p.paid_out + payout;
        transfer::public_transfer(coin::take(&mut p.bank, payout, ctx), player);
        let bank = p.bank.value();
        let peak = p.peak();
        if (payout > stake && at_or_below(bank, peak, HALT_AT_PCT)) {
            p.halted = true;
            event::emit(BetsHalted<T> { bank, peak });
        };
    };
    event::emit(RoundClosed<T> { player, stake, payout, bank: p.bank.value() });
}

fun at_or_below(bank: u64, peak: u64, pct: u64): bool {
    (bank as u128) * 100 <= (peak as u128) * (pct as u128)
}

// === Deposits and withdrawals ===

public(package) fun request_deposit<T>(p: &mut Pool<T>, c: Coin<T>, now: u64, ctx: &mut TxContext) {
    let owner = ctx.sender();
    // An overdue settlement runs first, so the request waits for the next one.
    if (p.is_due(now)) p.settle(now);
    p.collect(owner, ctx);
    let amount = c.value();
    assert!(amount >= p.min_deposit(), EDepositTooSmall);
    if (!p.operators.contains(&owner)) {
        assert!(p.public_deposits, EDepositsClosed);
        let total = (p.bank.value() as u128) + (p.incoming.value() as u128) + (amount as u128);
        assert!(total <= (p.deposit_cap as u128), ECapReached);
        let held = (p.value_of(owner) as u128) + (amount as u128);
        assert!(held * (MAX_HOLDER_DIVISOR as u128) <= total, EShareLimit);
    };
    if (!p.positions.contains(owner)) p.positions.add(owner, Position {
        shares: 0, unlock_ms: 0, pending_deposit: 0, pending_shares: 0, pending_epoch: 0, deposited: 0, withdrawn: 0,
    });
    let epoch = p.epoch;
    let pos = &mut p.positions[owner];
    assert!(pos.pending_deposit == 0 && pos.pending_shares == 0, EPendingRequest);
    pos.pending_deposit = amount;
    pos.pending_epoch = epoch;
    p.incoming.join(c.into_balance());
    event::emit(DepositRequested<T> { owner, amount, epoch });
    // The first money in an empty pool has nobody to wait for.
    if (p.shares == 0) {
        p.settle(now);
        p.collect(owner, ctx);
    }
}

public(package) fun request_withdraw<T>(p: &mut Pool<T>, shares: u128, now: u64, ctx: &mut TxContext) {
    let owner = ctx.sender();
    if (p.is_due(now)) p.settle(now);
    p.collect(owner, ctx);
    assert!(p.positions.contains(owner), ENoShares);
    let epoch = p.epoch;
    let pos = &mut p.positions[owner];
    assert!(pos.pending_deposit == 0 && pos.pending_shares == 0, EPendingRequest);
    assert!(shares > 0 && shares <= pos.shares, ENoShares);
    assert!(now >= pos.unlock_ms, ELocked);
    pos.shares = pos.shares - shares;
    pos.pending_shares = shares;
    pos.pending_epoch = epoch;
    p.leaving = p.leaving + shares;
    event::emit(WithdrawRequested<T> { owner, shares, epoch });
}

/// Anyone may run a due settlement.
public(package) fun settle_due<T>(p: &mut Pool<T>, now: u64) {
    assert!(p.is_due(now), ETooEarly);
    p.settle(now);
}

/// Collects an executed request: shares for a deposit, coins for a withdrawal.
public(package) fun claim<T>(p: &mut Pool<T>, now: u64, ctx: &mut TxContext) {
    if (p.is_due(now)) p.settle(now);
    assert!(p.collect(ctx.sender(), ctx), ENothingToClaim);
}

fun is_due<T>(p: &Pool<T>, now: u64): bool { p.shares > 0 && now >= p.next_settle_ms }

fun settle<T>(p: &mut Pool<T>, now: u64) {
    let gross = p.bank.value();

    // 1. Protocol fee on the profit above the high-water mark.
    let mut fee = 0;
    if (p.shares > 0) {
        let mark = mul_div_up(p.hwm, p.shares, PRICE_SCALE);
        if ((gross as u256) > mark) {
            let profit = ((gross as u256) - mark) as u64;
            fee = mul_div(profit as u128, FEE_BPS as u128, 10_000) as u64;
            p.protocol.join(p.bank.split(fee));
            p.fees = p.fees + fee;
        };
    };
    let equity = gross - fee;
    let shares = p.shares;

    // 2. All withdrawals and deposits at the same price.
    let burned = p.leaving;
    let withdrawn = if (shares > 0) mul_div(burned, equity as u128, shares) as u64 else 0;
    let deposited = p.incoming.value();
    let fresh = shares == 0 || equity == 0;
    let minted = if (fresh) (deposited as u128) * INITIAL_SHARES else mul_div(deposited as u128, shares, equity as u128);
    p.outgoing.join(p.bank.split(withdrawn));
    p.bank.join(p.incoming.withdraw_all());
    p.shares = shares - burned + minted;
    p.leaving = 0;
    p.hwm = if (fresh) PRICE_SCALE / INITIAL_SHARES
        else p.hwm.max(mul_div(equity as u128, PRICE_SCALE, shares));

    // 3. The drawdown window moves on. The peak is scaled with the bank, so fee,
    // deposits and withdrawals do not look like losses or profits.
    let bank = p.bank.value();
    let peak = p.peak_now.max(gross);
    p.peak_before = if (gross == 0) bank else mul_div(peak as u128, bank as u128, gross as u128).min(MAX_U64) as u64;
    p.peak_now = bank;

    p.epochs.add(p.epoch, Epoch { time_ms: now, equity, shares, fee, deposited, minted, withdrawn, burned });
    event::emit(Settled<T> { epoch: p.epoch, equity, shares, fee, deposited, withdrawn });
    p.epoch = p.epoch + 1;
    // The schedule stays the same when somebody settles late.
    p.next_settle_ms = if (shares == 0) now + p.epoch_ms
        else p.next_settle_ms + ((now - p.next_settle_ms) / p.epoch_ms + 1) * p.epoch_ms;
}

#[allow(lint(self_transfer))]
fun collect<T>(p: &mut Pool<T>, owner: address, ctx: &mut TxContext): bool {
    if (!p.positions.contains(owner)) return false;
    let epoch = p.epoch;
    let pos = &mut p.positions[owner];
    if (pos.pending_epoch >= epoch) return false;
    if (pos.pending_deposit > 0) {
        let e = &p.epochs[pos.pending_epoch];
        pos.shares = pos.shares + mul_div(pos.pending_deposit as u128, e.minted, e.deposited as u128);
        pos.unlock_ms = e.time_ms + p.lock_ms;
        pos.deposited = pos.deposited + pos.pending_deposit;
        pos.pending_deposit = 0;
        true
    } else if (pos.pending_shares > 0) {
        let e = &p.epochs[pos.pending_epoch];
        let amount = mul_div(pos.pending_shares, e.withdrawn as u128, e.burned) as u64;
        pos.withdrawn = pos.withdrawn + amount;
        pos.pending_shares = 0;
        transfer::public_transfer(coin::take(&mut p.outgoing, amount, ctx), owner);
        event::emit(WithdrawPaid<T> { owner, amount });
        true
    } else false
}

// === Protocol money and affiliates ===

/// Pays the sender's commission from the protocol's money. If that is short, the
/// rest stays claimable: depositors never pay it.
#[allow(lint(self_transfer))]
public(package) fun claim_commission<T>(p: &mut Pool<T>, ctx: &mut TxContext) {
    let referrer = ctx.sender();
    let amount = affiliate::take_claimable(&mut p.id, referrer, p.protocol.value());
    p.affiliates_owed = p.affiliates_owed - amount;
    transfer::public_transfer(coin::take(&mut p.protocol, amount, ctx), referrer);
}

public(package) fun top_up_protocol<T>(p: &mut Pool<T>, c: Coin<T>) { p.protocol.join(c.into_balance()); }

/// The protocol can take only what it does not owe to affiliates.
public(package) fun take_protocol<T>(p: &mut Pool<T>, amount: u64, ctx: &mut TxContext): Coin<T> {
    assert!(amount <= p.protocol.value() && p.protocol.value() - amount >= p.affiliates_owed, EReserved);
    event::emit(ProtocolPaid<T> { amount });
    coin::take(&mut p.protocol, amount, ctx)
}

public(package) fun affiliate_stats<T>(p: &Pool<T>, referrer: address, mode: u8): (u64, u64, u64, u64, u64, u64) {
    affiliate::stats(&p.id, referrer, mode)
}

// === Admin ===

public(package) fun set_public_deposits<T>(p: &mut Pool<T>, public_deposits: bool, deposit_cap: u64) {
    p.public_deposits = public_deposits;
    p.deposit_cap = deposit_cap;
    event::emit(DepositRules<T> { public_deposits, deposit_cap });
}

public(package) fun set_operator<T>(p: &mut Pool<T>, owner: address, allowed: bool) {
    if (allowed && !p.operators.contains(&owner)) p.operators.insert(owner);
    if (!allowed && p.operators.contains(&owner)) p.operators.remove(&owner);
    event::emit(OperatorSet<T> { owner, allowed });
}

/// Absolute limit on top of bank / 10000, which always applies.
public(package) fun set_max_bet<T>(p: &mut Pool<T>, max_bet: u64) {
    assert!(max_bet >= p.min_bet, EBadParams);
    p.max_bet = max_bet;
}

/// Bets go on after a check. The drawdown is counted from the present bank.
public(package) fun resume<T>(p: &mut Pool<T>) {
    p.halted = false;
    p.peak_before = 0;
    p.peak_now = p.bank.value();
    event::emit(BetsResumed<T> { bank: p.bank.value() });
}

// === Views ===

public fun bank_value<T>(p: &Pool<T>): u64 { p.bank.value() }
public fun protocol_value<T>(p: &Pool<T>): u64 { p.protocol.value() }
public fun affiliates_owed<T>(p: &Pool<T>): u64 { p.affiliates_owed }
public fun total_shares<T>(p: &Pool<T>): u128 { p.shares }
public fun is_halted<T>(p: &Pool<T>): bool { p.halted }
public fun current_epoch<T>(p: &Pool<T>): u64 { p.epoch }
public fun next_settle_ms<T>(p: &Pool<T>): u64 { p.next_settle_ms }
public fun min_bet<T>(p: &Pool<T>): u64 { p.min_bet }
public fun min_deposit<T>(p: &Pool<T>): u64 { p.min_bet * MIN_DEPOSIT_BETS }
public fun peak<T>(p: &Pool<T>): u64 { p.peak_before.max(p.peak_now) }

/// (largest base bet, largest payout of a round) at the present bank
public fun limits<T>(p: &Pool<T>): (u64, u64) {
    let mut bank = p.bank.value();
    if (at_or_below(bank, p.peak(), TIGHTEN_AT_PCT)) bank = bank / 2;
    ((bank / BET_DIVISOR).min(p.max_bet), bank / PAYOUT_DIVISOR)
}

/// Present value of a depositor's shares, before the fee on open profit.
/// Includes shares requested for withdrawal and not executed yet.
public fun value_of<T>(p: &Pool<T>, owner: address): u64 {
    if (!p.positions.contains(owner) || p.shares == 0) return 0;
    let pos = &p.positions[owner];
    let waiting = if (pos.pending_epoch == p.epoch) pos.pending_shares else 0;
    mul_div(pos.shares + waiting, p.bank.value() as u128, p.shares) as u64
}

/// (shares, unlock time, requested deposit, shares requested to withdraw, epoch
/// of the request, total deposited, total withdrawn)
public fun position<T>(p: &Pool<T>, owner: address): (u128, u64, u64, u128, u64, u64, u64) {
    if (!p.positions.contains(owner)) return (0, 0, 0, 0, 0, 0, 0);
    let x = &p.positions[owner];
    (x.shares, x.unlock_ms, x.pending_deposit, x.pending_shares, x.pending_epoch, x.deposited, x.withdrawn)
}

// === Math ===

const MAX_U64: u128 = 18_446_744_073_709_551_615;

fun mul_div(a: u128, b: u128, c: u128): u128 { ((a as u256) * (b as u256) / (c as u256)) as u128 }
fun mul_div_up(a: u128, b: u128, c: u128): u256 { ((a as u256) * (b as u256) + (c as u256) - 1) / (c as u256) }

#[test_only]
/// Result of a bet without the game: positive or negative for the bank.
public fun win_for_testing<T>(p: &mut Pool<T>, amount: u64, ctx: &mut TxContext) {
    p.peak_now = p.peak_now.max(p.bank.value());
    p.bank.join(coin::mint_for_testing<T>(amount, ctx).into_balance());
}
#[test_only]
public fun lose_for_testing<T>(p: &mut Pool<T>, amount: u64) {
    p.peak_now = p.peak_now.max(p.bank.value());
    balance::destroy_for_testing(p.bank.split(amount));
}
