/// Shared by the slots added in v12: drawing symbols, settling a round and the
/// event the site replays it from.
module casino::slot_kit;

use casino::casino::{Self, House};
use casino::pool::{Pool, Round};
use sui::coin::Coin;
use sui::event;
use sui::random::RandomGenerator;

/// The payment must be exactly 100 bets.
const EBadPrice: u64 = 10;

/// Price of a bought bonus, in bets.
const BUY_PRICE_X: u64 = 100;
/// Largest win, in bets.
const MAX_WIN_X: u64 = 5000;
/// Wins are counted in 1/100 of the bet.
const UNITS: u64 = 100;

/// One settled round. `cells` holds every random draw in the order it was made
/// (symbols, reel stops, reel heights, coin values), so anyone can replay the
/// round from it. `units` is the win in 1/100 of the bet, before the limit of
/// the pool; `free` the number of free spins or respins played.
public struct SlotRound has copy, drop {
    game: u8,
    player: address,
    bet: u64,
    /// What the player paid: the bet, or 100 bets for a bought bonus.
    stake: u64,
    cells: vector<u8>,
    free: u64,
    units: u64,
    payout: u64,
    capped: bool,
}

/// Takes the bet into the pool.
public(package) fun open<T>(house: &House, pool: &mut Pool<T>, bet: Coin<T>, edge_bps: u64): (Round<T>, u64) {
    let amount = bet.value();
    (casino::open(house, pool, bet, 1, edge_bps), amount)
}

/// Takes the price of a bought bonus into the pool.
public(package) fun open_buy<T>(house: &House, pool: &mut Pool<T>, payment: Coin<T>, bet: u64, edge_bps: u64): Round<T> {
    assert!(payment.value() as u128 == (bet as u128) * (BUY_PRICE_X as u128), EBadPrice);
    casino::open(house, pool, payment, BUY_PRICE_X, edge_bps)
}

/// Pays the round and emits its event.
public(package) fun close<T>(
    house: &House,
    pool: &mut Pool<T>,
    round: Round<T>,
    game: u8,
    bet: u64,
    stake: u64,
    cells: vector<u8>,
    free: u64,
    units: u64,
    ctx: &mut TxContext,
) {
    let units = units.min(MAX_WIN_X * UNITS);
    let full = ((bet as u128) * (units as u128) / (UNITS as u128)) as u64;
    let payout = full.min(round.round_cap());
    casino::close(house, pool, round, payout, ctx);
    event::emit(SlotRound { game, player: ctx.sender(), bet, stake, cells, free, units, payout, capped: payout < full });
}

public(package) fun price(bet: u64): u64 { bet * BUY_PRICE_X }

// === Draws ===
// Tables have 1024 entries and strips 64 stops, so masking a random number
// keeps every entry equally likely.

/// Draws an entry of a table and records it.
public(package) fun draw(g: &mut RandomGenerator, table: &vector<u8>, cells: &mut vector<u8>): u8 {
    let v = table[(g.generate_u16() & 1023) as u64];
    cells.push_back(v);
    v
}

/// Stops the five 3-row reels: 15 symbols, reel by reel, top row first.
public(package) fun spin_reels(g: &mut RandomGenerator, strips: &vector<u8>, cells: &mut vector<u8>): vector<u8> {
    let mut grid = vector[];
    let mut off = 0;
    while (off < 320) {
        let stop = g.generate_u8() & 63;
        cells.push_back(stop);
        let p = stop as u64;
        grid.push_back(strips[off + p]);
        grid.push_back(strips[off + ((p + 1) & 63)]);
        grid.push_back(strips[off + ((p + 2) & 63)]);
        off = off + 64;
    };
    grid
}

/// Win on all lines, left to right from reel 1. `wild` replaces every symbol; a
/// line of wilds only pays as `all_wild`. `pay` is indexed [symbol * 6 + count].
public(package) fun line_wins(grid: &vector<u8>, lines: &vector<u8>, pay: &vector<u64>, wild: u8, all_wild: u8): u64 {
    let end = lines.length();
    let mut units = 0;
    let mut l = 0;
    while (l < end) {
        let mut s = grid[lines[l] as u64];
        let mut n = 1;
        while (n < 5) {
            let v = grid[n * 3 + (lines[l + n] as u64)];
            if (v != s && v != wild) {
                if (s != wild) break;
                s = v;
            };
            n = n + 1;
        };
        if (s == wild) s = all_wild;
        units = units + pay[(s as u64) * 6 + n];
        l = l + 5;
    };
    units
}

public(package) fun count(grid: &vector<u8>, symbol: u8): u64 {
    let end = grid.length();
    let mut n = 0;
    let mut i = 0;
    while (i < end) { if (grid[i] == symbol) n = n + 1; i = i + 1; };
    n
}

/// Free spins left after a retrigger, so that a round never has more than `cap`.
public(package) fun more_spins(left: u64, extra: u64, done: u64, cap: u64): u64 {
    let left = left + extra;
    if (done + left > cap) cap - done else left
}

#[test_only]
public fun round_for_testing(e: &SlotRound): (vector<u8>, u64, u64) { (e.cells, e.free, e.units) }
