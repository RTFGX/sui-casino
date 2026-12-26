/// Star Atlas: 5 reels x 3 rows, 10 paylines. The Atlas symbol is wild and
/// scatter; 3+ Atlases start 10 free spins with a random expanding symbol.
/// The whole round (including all free spins) is settled in one transaction
/// with Sui randomness. RTP 96.29% (exact enumeration, tools/slots).
module casino::star_atlas;

use casino::casino::{Self, House};
use sui::coin::Coin;
use sui::event;
use sui::random::{Random, RandomGenerator, new_generator};
use sui::sui::SUI;

const BOOK: u8 = 9;
const REELS: u64 = 5;
const STRIP_LEN: u64 = 38;
/// 0.1 SUI
const MAX_BET: u64 = 100_000_000;
/// House edge, rounded down (RTP 96.29%).
const EDGE_BPS: u64 = 370;
const MAX_WIN_X: u64 = 5000;
const FREE_SPINS: u64 = 10;
const MAX_FREE: u64 = 50;
/// Bonus buy price: 100x the base bet.
const BUY_PRICE_X: u64 = 100;
/// The payout cap must cover 10 prices (1000x the base bet), which keeps the
/// RTP of a bought bonus at 91.4% or more.
const BUY_MIN_CAP_X: u64 = 10;
/// House edge of the bonus buy, rounded down (RTP 92.9%).
const BUY_EDGE_BPS: u64 = 700;
/// A bought bonus is richer than a triggered one: 15 spins, and the two
/// weakest expanding symbols (4 ace, 7 owl) are left out.
const BUY_FREE_SPINS: u64 = 15;
const BUY_SPECIALS: vector<u8> = vector[0, 1, 2, 3, 5, 6, 8];
const EBadBet: u64 = 10;

/// Reel strips, 5 x 38, symbols: 0..4 = 10 J Q K A, 5 hourglass, 6 astrolabe,
/// 7 owl, 8 astronomer, 9 atlas (wild + scatter).
const STRIPS: vector<u8> = vector[0, 7, 4, 1, 8, 5, 2, 9, 6, 3, 3, 0, 7, 4, 1, 8, 5, 2, 6, 6, 3, 0, 4, 1, 5, 2, 3, 0, 4, 1, 2, 2, 3, 0, 1, 0, 1, 0, 1, 8, 5, 2, 9, 6, 3, 0, 7, 4, 4, 1, 8, 5, 2, 6, 3, 0, 7, 4, 1, 5, 2, 6, 3, 0, 0, 4, 1, 2, 3, 3, 0, 1, 2, 0, 1, 0, 2, 9, 6, 3, 0, 7, 4, 1, 8, 5, 5, 2, 6, 3, 0, 7, 4, 1, 8, 5, 2, 6, 3, 0, 4, 1, 1, 2, 3, 0, 4, 1, 2, 3, 0, 1, 0, 0, 3, 0, 7, 4, 1, 8, 5, 2, 9, 6, 6, 3, 0, 7, 4, 1, 8, 5, 2, 6, 3, 0, 4, 1, 5, 2, 2, 3, 0, 4, 1, 2, 3, 0, 1, 0, 1, 0, 4, 1, 8, 5, 2, 9, 6, 3, 0, 7, 7, 4, 1, 8, 5, 2, 6, 3, 0, 0, 4, 1, 5, 2, 6, 3, 3, 0, 4, 1, 2, 3, 0, 1, 2, 0, 1, 0];
/// Line pays in line bets, [symbol * 6 + count].
const PAY: vector<u64> = vector[0,0,0,5,25,100, 0,0,0,5,25,100, 0,0,0,5,25,100, 0,0,0,5,40,150, 0,0,0,5,40,150, 0,0,5,30,100,750, 0,0,5,30,100,750, 0,0,5,40,400,2000, 0,0,10,100,1000,5000];
/// Scatter pays in line bets (= 2x / 20x / 200x total bet).
const SCATTER: vector<u64> = vector[0, 0, 0, 20, 200, 2000];
/// 10 paylines, row index per reel.
const LINES: vector<u8> = vector[1,1,1,1,1, 0,0,0,0,0, 2,2,2,2,2, 0,1,2,1,0, 2,1,0,1,2, 1,2,2,2,1, 1,0,0,0,1, 2,2,1,0,0, 0,0,1,2,2, 2,1,1,1,0];

/// One settled round. `stops` = 5 reel positions of the paid spin,
/// `free_stops` = 5 positions per free spin. Wins are recomputed by the site
/// from the stops; `units` is the total win in line bets before caps.
public struct AtlasSpin has copy, drop {
    player: address,
    bet: u64,
    stops: vector<u8>,
    special: u8,
    free_stops: vector<u8>,
    units: u64,
    payout: u64,
    capped: bool,
}

entry fun spin(house: &mut House, r: &Random, bet: Coin<SUI>, ctx: &mut TxContext) {
    let (amount, cap) = casino::slot_open(house, bet, MAX_BET, EDGE_BPS, ctx);
    let mut g = new_generator(r, ctx);
    let t = tables();
    let stops = draw(&mut g);
    let (mut units, books) = eval(&t, &stops, 255);
    let mut special = 255u8;
    let mut free_stops = vector[];
    if (books >= 3) {
        special = g.generate_u8_in_range(0, 8);
        let (u, f) = free_spins(&mut g, &t, special, FREE_SPINS);
        units = units + u;
        free_stops = f;
    };
    let full = ((amount as u128) * (units as u128) / 10) as u64;
    let mut payout = full;
    if (payout > amount * MAX_WIN_X) payout = amount * MAX_WIN_X;
    if (payout > cap) payout = cap;
    casino::slot_pay(house, payout, ctx);
    event::emit(AtlasSpin {
        player: ctx.sender(),
        bet: amount,
        stops,
        special,
        free_stops,
        units,
        payout,
        capped: payout < full,
    });
}

/// Bonus buy: pay BUY_PRICE_X times `bet` and get 15 free spins straight away
/// (expanding symbol from BUY_SPECIALS, retriggers as usual). `bet` is the
/// base bet the wins are paid on. The event has empty `stops`.
/// Bonus EV is 92.93x bet (exact), so RTP 92.9% at 100x.
entry fun buy_bonus(house: &mut House, r: &Random, payment: Coin<SUI>, bet: u64, ctx: &mut TxContext) {
    assert!(bet >= 10_000_000 && bet <= MAX_BET, EBadBet);
    assert!(payment.value() == bet * BUY_PRICE_X, EBadBet);
    let (paid, cap) = casino::slot_open_x(house, payment, MAX_BET * BUY_PRICE_X, BUY_MIN_CAP_X, BUY_EDGE_BPS, ctx);
    let mut g = new_generator(r, ctx);
    let t = tables();
    let specials = BUY_SPECIALS;
    let special = specials[g.generate_u8_in_range(0, 6) as u64];
    let (units, free_stops) = free_spins(&mut g, &t, special, BUY_FREE_SPINS);
    let full = ((bet as u128) * (units as u128) / 10) as u64;
    let mut payout = full;
    if (payout > bet * MAX_WIN_X) payout = bet * MAX_WIN_X;
    if (payout > cap) payout = cap;
    casino::slot_pay(house, payout, ctx);
    event::emit(AtlasSpin { player: ctx.sender(), bet: paid, stops: vector[], special, free_stops, units, payout, capped: payout < full });
}

/// `count` free spins with an expanding `special`, +10 on 3+ Atlases (max 50).
fun free_spins(g: &mut RandomGenerator, t: &Tables, special: u8, count: u64): (u64, vector<u8>) {
    let mut units = 0;
    let mut free_stops = vector[];
    let mut left = count;
    let mut done = 0;
    while (left > 0) {
        left = left - 1;
        done = done + 1;
        let s = draw(g);
        let (u, b) = eval(t, &s, special);
        units = units + u;
        free_stops.append(s);
        if (b >= 3 && done + left + FREE_SPINS <= MAX_FREE) left = left + FREE_SPINS;
    };
    (units, free_stops)
}

fun draw(g: &mut RandomGenerator): vector<u8> {
    let mut v = vector[];
    let mut i = 0;
    while (i < REELS) {
        v.push_back(g.generate_u8_in_range(0, (STRIP_LEN - 1) as u8));
        i = i + 1;
    };
    v
}

/// Constant tables copied once per round (constant access copies the vector).
public struct Tables has drop {
    strips: vector<u8>,
    pay: vector<u64>,
    scatter: vector<u64>,
    lines: vector<u8>,
}

fun tables(): Tables { Tables { strips: STRIPS, pay: PAY, scatter: SCATTER, lines: LINES } }

fun cell(t: &Tables, stops: &vector<u8>, reel: u64, row: u64): u8 {
    let pos = ((stops[reel] as u64) + row) % STRIP_LEN;
    t.strips[reel * STRIP_LEN + pos]
}

/// Win of one spin in line bets (lines + scatter + expanding symbol when
/// `special` < 9) and the number of Atlas symbols on screen.
fun eval(t: &Tables, stops: &vector<u8>, special: u8): (u64, u64) {
    let mut win = 0;
    let mut l = 0;
    while (l < 10) {
        let mut sym = 255u8;
        let mut n = 0;
        let mut reel = 0;
        while (reel < REELS) {
            let s = cell(t, stops, reel, t.lines[l * 5 + reel] as u64);
            if (s == BOOK) n = n + 1
            else if (sym == 255) { sym = s; n = n + 1 }
            else if (s == sym) n = n + 1
            else break;
            reel = reel + 1;
        };
        if (sym != 255) win = win + t.pay[(sym as u64) * 6 + n];
        l = l + 1;
    };
    let mut books = 0;
    let mut reels_with = 0;
    let mut reel = 0;
    while (reel < REELS) {
        let mut has = false;
        let mut row = 0;
        while (row < 3) {
            let s = cell(t, stops, reel, row);
            if (s == BOOK) books = books + 1;
            if (s == special) has = true;
            row = row + 1;
        };
        if (has) reels_with = reels_with + 1;
        reel = reel + 1;
    };
    win = win + t.scatter[if (books > 5) 5 else books];
    if (special < BOOK) win = win + t.pay[(special as u64) * 6 + reels_with] * 10;
    (win, books)
}

#[test_only]
public fun eval_for_testing(stops: vector<u8>, special: u8): (u64, u64) { eval(&tables(), &stops, special) }

/// Expanding symbol and number of free spins of a settled round.
#[test_only]
public fun bonus_for_testing(e: &AtlasSpin): (u8, u64) { (e.special, e.free_stops.length() / REELS) }
