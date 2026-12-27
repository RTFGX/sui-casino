/// SUI Casino (testnet): coin flip, dice and crash, settled in one transaction
/// with Sui native randomness (0x8). House edge is 2% on every game.
///
/// Since v11 bets are played against the depositor pool of their coin
/// (`casino::pool`). House keeps the pause flag, the version gate and the
/// affiliate bindings. Its own bank belongs to versions v1-v10 and now only pays
/// the commission earned there.
module casino::casino;

use casino::affiliate;
use casino::pool::{Pool, Round};
use sui::balance::{Self, Balance};
use sui::coin::{Self, Coin};
use sui::dynamic_field as df;
use sui::event;
use sui::random::{Random, new_generator};
use sui::sui::SUI;

// === Errors ===
const EPaused: u64 = 1;
const EBadChoice: u64 = 4;
const EOldVersion: u64 = 7;
const EBadVersion: u64 = 8;

/// Version of this package. Bump it on every upgrade. Every published version
/// stays callable on chain for ever, so all player functions check it against
/// the minimum stored on House (see `set_min_version`).
const VERSION: u64 = 12;

// === Game ids (used in events) ===
const GAME_COIN: u8 = 0;
const GAME_DICE: u8 = 1;
const GAME_CRASH: u8 = 2;

/// Return to player, in percent (house edge 2%).
const RTP: u64 = 98;
const EDGE_BPS: u64 = 200;

public struct AdminCap has key, store { id: UID }

public struct House has key {
    id: UID,
    bank: Balance<SUI>,
    max_bet: u64,
    /// Only read by packages v1-v7; true once they are switched off.
    /// The current pause flag is the dynamic field `PausedKey`.
    paused: bool,
    bets: u64,
    wagered: u64,
    paid_out: u64,
}

/// Dynamic field keys on House.
public struct PausedKey has copy, drop, store {}
public struct MinVersionKey has copy, drop, store {}

/// Emitted for every settled bet. `result` is the coin side (0/1), the dice
/// roll (1..100) or the crash point x100 (e.g. 245 = 2.45x).
public struct BetSettled has copy, drop {
    game: u8,
    player: address,
    bet: u64,
    choice: u64,
    result: u64,
    won: bool,
    payout: u64,
}

public struct Funded has copy, drop { from: address, amount: u64 }

fun init(ctx: &mut TxContext) {
    transfer::share_object(House {
        id: object::new(ctx),
        bank: balance::zero(),
        max_bet: 1_000_000_000, // 1 SUI
        paused: false,
        bets: 0,
        wagered: 0,
        paid_out: 0,
    });
    transfer::transfer(AdminCap { id: object::new(ctx) }, ctx.sender());
}

// === Old bank (v1-v10) ===

/// Adds SUI to the old bank.
public fun fund(house: &mut House, c: Coin<SUI>, ctx: &TxContext) {
    event::emit(Funded { from: ctx.sender(), amount: c.value() });
    house.bank.join(c.into_balance());
}

public fun withdraw(_: &AdminCap, house: &mut House, amount: u64, ctx: &mut TxContext): Coin<SUI> {
    coin::take(&mut house.bank, amount, ctx)
}

public fun set_max_bet(_: &AdminCap, house: &mut House, max_bet: u64) {
    house.max_bet = max_bet;
}

public fun set_paused(_: &AdminCap, house: &mut House, paused: bool) {
    if (df::exists(&house.id, PausedKey {})) *df::borrow_mut(&mut house.id, PausedKey {}) = paused
    else df::add(&mut house.id, PausedKey {}, paused);
}

/// Switches off all package versions below `version`. Cannot be lowered.
/// Packages v1-v7 have no version check, so they are stopped through the old
/// pause flag, which newer versions ignore.
public fun set_min_version(_: &AdminCap, house: &mut House, version: u64) {
    assert!(version <= VERSION && version >= min_version(house), EBadVersion);
    house.paused = true;
    if (df::exists(&house.id, MinVersionKey {})) *df::borrow_mut(&mut house.id, MinVersionKey {}) = version
    else df::add(&mut house.id, MinVersionKey {}, version);
}

public(package) fun assert_version(house: &House) {
    assert!(VERSION >= min_version(house), EOldVersion);
}

fun assert_live(house: &House) {
    assert_version(house);
    assert!(!is_paused(house), EPaused);
}

// === Views ===
public fun bank_value(house: &House): u64 { house.bank.value() }
public fun max_bet(house: &House): u64 { house.max_bet }
public fun is_paused(house: &House): bool {
    df::exists(&house.id, PausedKey {}) && *df::borrow(&house.id, PausedKey {})
}
public fun min_version(house: &House): u64 {
    if (df::exists(&house.id, MinVersionKey {})) *df::borrow(&house.id, MinVersionKey {}) else 0
}

// === Games ===
// Random-consuming functions must be private `entry` (not `public`), so no
// other contract can wrap them and revert unfavourable results.

/// Coin flip: guess 0 (heads) or 1 (tails). Pays 1.96x.
entry fun coin_flip<T>(house: &House, pool: &mut Pool<T>, r: &Random, bet: Coin<T>, side: u8, ctx: &mut TxContext) {
    assert!(side < 2, EBadChoice);
    let amount = bet.value();
    let payout = mul_div(amount, 2 * RTP, 100);
    let mut g = new_generator(r, ctx);
    let result = g.generate_u8_in_range(0, 1);
    settle(house, pool, bet, GAME_COIN, side as u64, result as u64, result == side, payout, ctx);
}

/// Dice: roll 1..100, win if roll <= target (target 1..95).
/// Pays 98 / target (e.g. target 49 -> 2x).
entry fun dice<T>(house: &House, pool: &mut Pool<T>, r: &Random, bet: Coin<T>, target: u8, ctx: &mut TxContext) {
    assert!(target >= 1 && target <= 95, EBadChoice);
    let amount = bet.value();
    let payout = mul_div(amount, RTP, target as u64);
    let mut g = new_generator(r, ctx);
    let roll = g.generate_u8_in_range(1, 100);
    settle(house, pool, bet, GAME_DICE, target as u64, roll as u64, roll <= target, payout, ctx);
}

/// Crash (instant): pick a cash-out multiplier x100 (101 = 1.01x .. 10000 = 100x).
/// A crash point is drawn; win if it is >= your target. Pays target.
entry fun crash<T>(house: &House, pool: &mut Pool<T>, r: &Random, bet: Coin<T>, target_x100: u64, ctx: &mut TxContext) {
    assert!(target_x100 >= 101 && target_x100 <= 10_000, EBadChoice);
    let amount = bet.value();
    let payout = mul_div(amount, target_x100, 100);
    let mut g = new_generator(r, ctx);
    let u = g.generate_u64_in_range(0, 999_999);
    // crash point = 0.98 / (1 - u), in hundredths; P(point >= t) = 0.98 / t
    let point = RTP * 1_000_000 / (1_000_000 - u);
    settle(house, pool, bet, GAME_CRASH, target_x100, point, point >= target_x100, payout, ctx);
}

fun settle<T>(
    house: &House,
    pool: &mut Pool<T>,
    bet: Coin<T>,
    game: u8,
    choice: u64,
    result: u64,
    won: bool,
    payout: u64,
    ctx: &mut TxContext,
) {
    let amount = bet.value();
    let round = open(house, pool, bet, 1, EDGE_BPS);
    // The losing path must never cost more gas (or create more objects) than
    // the winning path, or a player could set a gas budget that aborts only
    // losing bets. Keep the payout the only difference between the two.
    let payout = if (won) payout else 0;
    close(house, pool, round, payout, ctx);
    event::emit(BetSettled { game, player: ctx.sender(), bet: amount, choice, result, won, payout });
}

fun mul_div(a: u64, b: u64, c: u64): u64 { ((a as u128) * (b as u128) / (c as u128)) as u64 }

// === Rounds (used by all games of this package) ===

/// Takes a bet worth `units` base bets into the pool (see `pool::open`).
/// `edge_bps` is the house edge of the game, rounded down.
public(package) fun open<T>(house: &House, pool: &mut Pool<T>, bet: Coin<T>, units: u64, edge_bps: u64): Round<T> {
    assert_live(house);
    pool.open(bet, units, edge_bps)
}

/// Pays the round and books it for the player's referrer.
public(package) fun close<T>(house: &House, pool: &mut Pool<T>, round: Round<T>, payout: u64, ctx: &mut TxContext) {
    pool.close(&house.id, round, payout, ctx);
}

// === Affiliate program, see `casino::affiliate` ===

/// Binds the sender to the address that referred them, in the mode that address
/// has chosen by now. Once per player.
public fun bind_referrer(house: &mut House, referrer: address, ctx: &TxContext) {
    assert_live(house);
    affiliate::bind(&mut house.id, ctx.sender(), referrer);
}

/// Pays the commission earned before v11, from the old bank. For later bets see
/// `lp::claim_commission`.
public fun claim_commission(house: &mut House, ctx: &mut TxContext) {
    assert_live(house);
    let amount = affiliate::take_claimable(&mut house.id, ctx.sender(), house.bank.value());
    house.paid_out = house.paid_out + amount;
    transfer::public_transfer(coin::take(&mut house.bank, amount, ctx), ctx.sender());
}

/// How the sender is paid for players referred from now on: 0 = RevShare
/// (share of net losses), 1 = share of turnover. Players who are already
/// bound keep the mode they came with.
public fun choose_affiliate_mode(house: &mut House, mode: u8, ctx: &TxContext) {
    assert_live(house);
    affiliate::choose_mode(&mut house.id, ctx.sender(), mode);
}

/// Affiliate terms in basis points, for new bets only: share of the house edge
/// on turnover (max 50%), RevShare of net losses (max 70%) and its limit as a
/// share of the theoretical margin (max 80%).
public fun set_affiliate_terms(_: &AdminCap, house: &mut House, turnover_bps: u64, rev_bps: u64, rev_limit_bps: u64) {
    affiliate::set_terms(&mut house.id, turnover_bps, rev_bps, rev_limit_bps);
}

/// Changes the RevShare percentage only.
public fun set_affiliate_share(_: &AdminCap, house: &mut House, bps: u64) {
    let (turnover_bps, _, rev_limit_bps) = affiliate::terms(&house.id);
    affiliate::set_terms(&mut house.id, turnover_bps, bps, rev_limit_bps);
}

/// RevShare percentage in basis points.
public fun affiliate_share(house: &House): u64 {
    let (_, rev_bps, _) = affiliate::terms(&house.id);
    rev_bps
}
/// (turnover share, RevShare, RevShare limit), see `set_affiliate_terms`
public fun affiliate_terms(house: &House): (u64, u64, u64) { affiliate::terms(&house.id) }
public fun affiliate_mode(house: &House, referrer: address): u8 { affiliate::chosen_mode(&house.id, referrer) }
public fun player_affiliate_mode(house: &House, player: address): u8 { affiliate::player_mode(&house.id, player) }
public fun referrer_of(house: &House, player: address): Option<address> { affiliate::referrer_of(&house.id, player) }
/// Before v11, both modes together: (players, bets, wagered, won_by_players, claimable, claimed)
public fun affiliate_stats(house: &House, referrer: address): (u64, u64, u64, u64, u64, u64) {
    let (p0, b0, w0, o0, a0, c0) = affiliate::stats(&house.id, referrer, 0);
    let (p1, b1, w1, o1, a1, c1) = affiliate::stats(&house.id, referrer, 1);
    (p0 + p1, b0 + b1, w0 + w1, o0 + o1, a0 + a1, c0 + c1)
}
/// The same for one mode (0 = RevShare, 1 = turnover)
public fun affiliate_stats_by_mode(house: &House, referrer: address, mode: u8): (u64, u64, u64, u64, u64, u64) {
    affiliate::stats(&house.id, referrer, mode)
}

#[test_only]
public fun init_for_testing(ctx: &mut TxContext) { init(ctx) }

#[test_only]
public fun legacy_affiliate_for_testing(house: &mut House, player: address, referrer: address, wagered: u64, claimed: u64) {
    affiliate::add_legacy_for_testing(&mut house.id, player, referrer, wagered, claimed);
}
