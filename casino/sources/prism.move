/// Prism: 5 reels x 3 rows, 10 lines paying both ways. The Prism wild lands
/// only on reels 2-4; it expands over its reel, stays, and gives a respin.
/// A new Prism during a respin expands too and gives another (max 3).
/// Whole round in one transaction with Sui randomness. RTP 95.99% (exact
/// enumeration, tools/slots/exactprism.c).
module casino::prism;

use casino::casino::{Self, House};
use casino::pool::Pool;
use sui::coin::Coin;
use sui::event;
use sui::random::{Random, RandomGenerator, new_generator};

const WILD: u8 = 7;
/// House edge, rounded down (RTP 95.99%).
const EDGE_BPS: u64 = 400;
const MAX_WIN_X: u64 = 500;

/// Symbols: 0 amethyst, 1 sapphire, 2 amber, 3 emerald, 4 citrine, 5 seven, 6 diamond, 7 prism (wild).
const STRIPS: vector<u8> = vector[0, 3, 6, 1, 4, 2, 5, 5, 0, 3, 1, 4, 2, 2, 0, 3, 1, 4, 2, 0, 3, 1, 4, 2, 0, 3, 1, 1, 2, 0, 0, 2, 5, 0, 3, 6, 1, 4, 7, 2, 5, 0, 3, 6, 1, 4, 4, 2, 5, 0, 3, 6, 1, 1, 4, 2, 5, 0, 3, 6, 6, 1, 4, 2, 5, 0, 3, 3, 1, 4, 2, 5, 0, 0, 3, 1, 4, 2, 5, 0, 3, 1, 4, 2, 2, 0, 3, 1, 4, 2, 0, 3, 1, 4, 4, 2, 0, 3, 1, 1, 4, 2, 0, 3, 1, 4, 2, 0, 3, 3, 1, 4, 2, 0, 0, 3, 1, 2, 0, 3, 1, 2, 2, 0, 1, 2, 0, 1, 0, 1, 1, 0, 4, 7, 2, 5, 0, 3, 6, 1, 1, 4, 2, 5, 0, 3, 6, 6, 1, 4, 2, 5, 0, 3, 3, 6, 1, 4, 2, 5, 0, 0, 3, 6, 1, 4, 2, 5, 5, 0, 3, 1, 4, 2, 2, 5, 0, 3, 1, 4, 2, 0, 3, 1, 4, 4, 2, 0, 3, 1, 1, 4, 2, 0, 3, 1, 4, 2, 0, 3, 3, 1, 4, 2, 0, 0, 3, 1, 4, 2, 0, 3, 1, 4, 2, 2, 0, 3, 1, 2, 0, 3, 1, 2, 0, 1, 1, 2, 0, 1, 0, 1, 0, 6, 1, 4, 7, 2, 5, 0, 3, 3, 6, 1, 4, 2, 5, 0, 0, 3, 6, 1, 4, 2, 5, 5, 0, 3, 6, 1, 4, 2, 2, 5, 0, 3, 6, 1, 4, 2, 5, 0, 3, 1, 4, 4, 2, 5, 0, 3, 1, 1, 4, 2, 0, 3, 1, 4, 2, 0, 3, 3, 1, 4, 2, 0, 0, 3, 1, 4, 2, 0, 3, 1, 4, 2, 2, 0, 3, 1, 4, 2, 0, 3, 1, 4, 2, 0, 3, 1, 1, 2, 0, 3, 1, 2, 0, 1, 2, 0, 0, 1, 0, 1, 0, 3, 6, 1, 4, 2, 5, 5, 0, 3, 1, 4, 2, 2, 0, 3, 1, 4, 2, 0, 3, 1, 4, 2, 0, 3, 1, 1, 2, 0, 0];
const LENS: vector<u64> = vector[31, 101, 101, 101, 31];
const OFFS: vector<u64> = vector[0, 31, 132, 233, 334];
/// Line pays in line bets, [symbol * 6 + count].
const PAY: vector<u64> = vector[0,0,0,5,10,25, 0,0,0,5,10,25, 0,0,0,7,15,40, 0,0,0,8,20,50, 0,0,0,10,25,60, 0,0,0,12,60,120, 0,0,0,25,100,250];
const LINES: vector<u8> = vector[1,1,1,1,1, 0,0,0,0,0, 2,2,2,2,2, 0,1,2,1,0, 2,1,0,1,2, 0,0,1,2,2, 2,2,1,0,0, 1,0,1,2,1, 1,2,1,0,1, 0,1,1,1,0];

/// One settled round: `stops` of the paid spin, then 5 stops per respin
/// (held reels repeat their old stop). The site recomputes all wins from them.
public struct PrismSpin has copy, drop {
    player: address,
    bet: u64,
    stops: vector<u8>,
    respins: vector<u8>,
    units: u64,
    payout: u64,
    capped: bool,
}

public struct Tables has drop { strips: vector<u8>, lens: vector<u64>, offs: vector<u64>, pay: vector<u64>, lines: vector<u8> }

fun tables(): Tables { Tables { strips: STRIPS, lens: LENS, offs: OFFS, pay: PAY, lines: LINES } }

entry fun spin<T>(house: &House, pool: &mut Pool<T>, r: &Random, bet: Coin<T>, ctx: &mut TxContext) {
    let amount = bet.value();
    let round = casino::open(house, pool, bet, 1, EDGE_BPS);
    let cap = round.round_cap();
    let mut g = new_generator(r, ctx);
    let t = tables();
    let mut stops = vector[];
    let mut reel = 0;
    while (reel < 5) { stops.push_back(draw(&mut g, &t, reel)); reel = reel + 1; };
    let first = stops;
    let (mut units, mut held) = eval(&t, &stops, 0);
    let mut respins = vector[];
    let mut new_wilds = held;
    let mut n = 0u64;
    while (new_wilds != 0 && n < 3) {
        n = n + 1;
        let mut reel = 0;
        while (reel < 5) {
            if ((held >> (reel as u8)) & 1 == 0) *&mut stops[reel] = draw(&mut g, &t, reel);
            reel = reel + 1;
        };
        respins.append(stops);
        let (u, w) = eval(&t, &stops, held);
        units = units + u;
        new_wilds = w & (held ^ 31);
        held = held | w;
    };
    let full = ((amount as u128) * (units as u128) / 10) as u64;
    let mut payout = full;
    if (payout > amount * MAX_WIN_X) payout = amount * MAX_WIN_X;
    if (payout > cap) payout = cap;
    casino::close(house, pool, round, payout, ctx);
    event::emit(PrismSpin { player: ctx.sender(), bet: amount, stops: first, respins, units, payout, capped: payout < full });
}

fun draw(g: &mut RandomGenerator, t: &Tables, reel: u64): u8 {
    g.generate_u8_in_range(0, (t.lens[reel] - 1) as u8)
}

/// Win in line bets with `held` wild reels (bit mask) and the mask of all
/// reels that are wild after this spin (held + newly landed prisms).
fun eval(t: &Tables, stops: &vector<u8>, held: u64): (u64, u64) {
    let mut grid = vector[];
    let mut wild = held;
    let mut reel = 0;
    while (reel < 5) {
        let mut row = 0;
        while (row < 3) {
            let pos = ((stops[reel] as u64) + row) % t.lens[reel];
            let s = t.strips[t.offs[reel] + pos];
            if (s == WILD) wild = wild | (1 << (reel as u8));
            grid.push_back(s);
            row = row + 1;
        };
        reel = reel + 1;
    };
    let mut win = 0;
    let mut l = 0;
    while (l < 10) {
        let a = sym(&grid, wild, 0, t.lines[l * 5] as u64);
        let mut n = 1;
        let mut reel = 1;
        while (reel < 5) {
            let s = sym(&grid, wild, reel, t.lines[l * 5 + reel] as u64);
            if (s == a || s == WILD) { n = n + 1; reel = reel + 1; } else break;
        };
        win = win + t.pay[(a as u64) * 6 + n];
        if (n < 5) {
            let b = sym(&grid, wild, 4, t.lines[l * 5 + 4] as u64);
            let mut m = 1;
            let mut reel = 4;
            while (reel > 0) {
                reel = reel - 1;
                let s = sym(&grid, wild, reel, t.lines[l * 5 + reel] as u64);
                if (s == b || s == WILD) m = m + 1 else break;
            };
            win = win + t.pay[(b as u64) * 6 + m];
        };
        l = l + 1;
    };
    (win, wild)
}

fun sym(grid: &vector<u8>, wild: u64, reel: u64, row: u64): u8 {
    if ((wild >> (reel as u8)) & 1 == 1) WILD else grid[reel * 3 + row]
}

#[test_only]
public fun eval_for_testing(stops: vector<u8>, held: u64): (u64, u64) { eval(&tables(), &stops, held) }
