/// Rooftop Cats: 5 reels x 3 rows, 20 lines. The wild cat (reels 2-4) carries
/// x2 or x3; the multipliers of the wilds in a line add up. 3 moons on reels 1,
/// 3 and 5 pay 5 bets and start 9-27 free spins, in which wild cats stay.
module casino::cats;

use casino::casino::House;
use casino::pool::Pool;
use casino::slot_kit::{Self as kit};
use sui::coin::Coin;
use sui::random::{Random, RandomGenerator, new_generator};

const GAME: u8 = 18;
const WILD: u8 = 10;
const MOON: u8 = 11;
// <tables> written by tools/slots/seven/gen.mjs
const LINES: vector<u8> = vector[1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 2, 2, 2, 2, 2, 0, 1, 2, 1, 0, 2, 1, 0, 1, 2, 1, 0, 0, 0, 1, 1, 2, 2, 2, 1, 0, 0, 1, 2, 2, 2, 2, 1, 0, 0, 1, 0, 1, 2, 1, 1, 2, 1, 0, 1, 0, 1, 1, 1, 0, 2, 1, 1, 1, 2, 0, 1, 0, 1, 0, 2, 1, 2, 1, 2, 1, 1, 0, 1, 1, 1, 1, 2, 1, 1, 0, 0, 2, 0, 0, 2, 2, 0, 2, 2, 0, 2, 2, 2, 0];
const PAY: vector<u64> = vector[0, 0, 0, 20, 50, 150, 0, 0, 0, 20, 50, 150, 0, 0, 0, 25, 50, 150, 0, 0, 0, 30, 70, 200, 0, 0, 0, 30, 70, 200, 0, 0, 0, 60, 150, 400, 0, 0, 0, 80, 200, 600, 0, 0, 0, 100, 300, 1000, 0, 0, 0, 150, 500, 1500, 0, 0, 0, 250, 800, 3000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const BASE: vector<u8> = vector[2, 5, 1, 4, 0, 3, 7, 6, 2, 9, 1, 11, 3, 4, 5, 8, 6, 2, 7, 1, 0, 3, 4, 5, 2, 9, 1, 6, 11, 3, 8, 7, 4, 2, 5, 1, 0, 3, 6, 4, 2, 9, 1, 7, 11, 3, 5, 8, 6, 4, 2, 1, 0, 3, 5, 7, 2, 9, 4, 1, 6, 11, 3, 8, 3, 6, 2, 0, 5, 1, 4, 8, 7, 3, 2, 6, 1, 9, 0, 4, 5, 3, 2, 7, 1, 6, 8, 10, 4, 3, 0, 5, 2, 1, 9, 4, 3, 6, 7, 2, 0, 5, 1, 8, 3, 4, 2, 6, 1, 9, 0, 7, 5, 3, 2, 4, 1, 6, 8, 10, 3, 0, 5, 2, 7, 4, 1, 9, 4, 1, 7, 3, 6, 2, 9, 5, 11, 1, 4, 3, 8, 2, 6, 7, 5, 1, 3, 10, 4, 2, 9, 11, 6, 1, 3, 8, 7, 5, 2, 4, 1, 3, 6, 2, 4, 9, 5, 10, 7, 11, 1, 3, 8, 2, 6, 4, 5, 1, 3, 2, 7, 9, 4, 11, 6, 1, 3, 8, 0, 5, 2, 10, 2, 0, 5, 1, 4, 8, 3, 7, 6, 2, 9, 1, 0, 3, 4, 5, 6, 2, 10, 7, 1, 8, 3, 4, 0, 5, 2, 9, 1, 6, 3, 4, 7, 2, 0, 5, 1, 8, 3, 6, 4, 2, 9, 1, 7, 0, 3, 5, 6, 4, 2, 10, 1, 8, 3, 0, 5, 7, 2, 4, 9, 1, 6, 3, 1, 3, 6, 2, 9, 5, 4, 0, 8, 1, 7, 3, 11, 2, 6, 4, 5, 1, 3, 0, 2, 9, 7, 6, 8, 1, 4, 3, 5, 2, 11, 0, 1, 3, 4, 6, 7, 2, 9, 5, 8, 1, 3, 4, 2, 0, 6, 7, 5, 1, 3, 2, 4, 9, 11, 6, 8, 1, 0, 3, 5, 2, 7, 4];
const FREE: vector<u8> = vector[0, 2, 1, 5, 4, 3, 7, 2, 0, 1, 6, 3, 4, 5, 8, 1, 9, 2, 0, 3, 1, 6, 4, 2, 5, 7, 0, 1, 3, 2, 8, 4, 0, 1, 5, 6, 9, 2, 3, 7, 0, 4, 1, 2, 3, 5, 8, 1, 6, 0, 4, 2, 3, 1, 5, 7, 0, 9, 2, 4, 1, 6, 3, 8, 3, 2, 6, 1, 0, 5, 4, 8, 3, 2, 1, 7, 0, 4, 5, 6, 1, 2, 3, 9, 1, 8, 10, 2, 4, 3, 0, 5, 7, 6, 1, 2, 4, 3, 1, 0, 5, 2, 8, 3, 9, 6, 1, 4, 7, 2, 0, 5, 1, 3, 4, 2, 6, 1, 8, 10, 3, 0, 5, 2, 7, 4, 1, 9, 1, 4, 3, 2, 7, 0, 6, 1, 5, 9, 4, 3, 2, 8, 1, 0, 5, 2, 6, 3, 1, 4, 7, 0, 2, 1, 3, 8, 5, 4, 6, 9, 0, 2, 1, 3, 7, 4, 1, 5, 2, 0, 3, 8, 6, 1, 2, 4, 5, 0, 3, 1, 7, 9, 2, 4, 6, 1, 3, 8, 0, 5, 2, 10, 2, 0, 1, 5, 4, 8, 3, 2, 7, 1, 6, 0, 3, 4, 5, 1, 2, 9, 10, 8, 3, 1, 6, 4, 2, 0, 5, 7, 1, 3, 2, 4, 0, 1, 5, 6, 8, 2, 3, 9, 7, 4, 1, 2, 0, 3, 5, 1, 6, 4, 10, 2, 8, 3, 1, 0, 5, 7, 2, 9, 4, 1, 6, 3, 1, 3, 0, 2, 6, 5, 1, 4, 9, 8, 3, 2, 0, 1, 7, 4, 5, 6, 2, 3, 0, 1, 2, 8, 4, 1, 3, 0, 5, 7, 9, 6, 2, 1, 3, 4, 0, 5, 1, 2, 8, 3, 6, 0, 4, 1, 7, 2, 5, 3, 9, 0, 1, 4, 2, 6, 8, 1, 3, 0, 5, 2, 7, 4];
const SCAT_PAY: u64 = 500;
const THREE: u64 = 1;
const ROOF: vector<u64> = vector[1, 1, 2, 3];
/// House edge, rounded down.
const EDGE_BPS: u64 = 390;
const BUY_EDGE_BPS: u64 = 510;
// </tables>

public struct Tables has drop { lines: vector<u8>, pay: vector<u64> }

entry fun spin<T>(house: &House, pool: &mut Pool<T>, r: &Random, bet: Coin<T>, ctx: &mut TxContext) {
    let (round, amount) = kit::open(house, pool, bet, EDGE_BPS);
    let mut g = new_generator(r, ctx);
    let mut cells = vector[];
    let (units, free) = play(&mut g, &mut cells);
    kit::close(house, pool, round, GAME, amount, amount, cells, free, units, ctx);
}

/// Buys the free spins for 100 bets.
entry fun buy_bonus<T>(house: &House, pool: &mut Pool<T>, r: &Random, payment: Coin<T>, bet: u64, ctx: &mut TxContext) {
    let round = kit::open_buy(house, pool, payment, bet, BUY_EDGE_BPS);
    let mut g = new_generator(r, ctx);
    let mut cells = vector[];
    let (units, free) = bonus(&mut g, &Tables { lines: LINES, pay: PAY }, &mut cells);
    kit::close(house, pool, round, GAME, bet, kit::price(bet), cells, free, units, ctx);
}

fun play(g: &mut RandomGenerator, cells: &mut vector<u8>): (u64, u64) {
    let t = Tables { lines: LINES, pay: PAY };
    let (units, moons) = one_spin(g, &BASE, &t, &mut no_cats(), cells);
    if (moons < 3) return (units, 0);
    let (won, free) = bonus(g, &t, cells);
    (units + SCAT_PAY + won, free)
}

fun bonus(g: &mut RandomGenerator, t: &Tables, cells: &mut vector<u8>): (u64, u64) {
    // nine windows open, with 1, 2 or 3 spins behind each
    let roof = ROOF;
    let mut spins = 0;
    let mut i = 0u64;
    while (i < 9) {
        let n = roof[(g.generate_u8() & 3) as u64];
        cells.push_back(n as u8);
        spins = spins + n;
        i = i + 1;
    };
    let strips = FREE;
    let mut cats = no_cats();
    let mut units = 0;
    let mut i = 0;
    while (i < spins) {
        let (won, _) = one_spin(g, &strips, t, &mut cats, cells);
        units = units + won;
        i = i + 1;
    };
    (units, spins)
}

/// Multiplier of the wild cat on each cell, 0 = no cat.
fun no_cats(): vector<u64> { vector[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }

/// (win, moons). Cats already in `cats` stay, new ones are added to it.
fun one_spin(g: &mut RandomGenerator, strips: &vector<u8>, t: &Tables, cats: &mut vector<u64>, cells: &mut vector<u8>): (u64, u64) {
    let grid = kit::spin_reels(g, strips, cells);
    let mut i = 3;
    while (i < 12) {
        if (cats[i] == 0 && grid[i] == WILD) {
            let m = if ((g.generate_u8() & 3) as u64 < THREE) 3 else 2;
            cells.push_back(m as u8);
            *&mut cats[i] = m;
        };
        i = i + 1;
    };
    let mut units = 0;
    let mut l = 0;
    while (l < 100) {
        // no cat on reel 1, so the line starts with a symbol
        let s = grid[t.lines[l] as u64];
        let mut mult = 0;
        let mut n = 1;
        while (n < 5) {
            let at = n * 3 + (t.lines[l + n] as u64);
            let m = cats[at];
            if (m == 0 && grid[at] != s) break;
            mult = mult + m;
            n = n + 1;
        };
        let p = t.pay[(s as u64) * 6 + n];
        units = units + (if (mult == 0) p else p * mult);
        l = l + 5;
    };
    (units, kit::count(&grid, MOON))
}

#[test_only]
public fun play_for_testing(g: &mut RandomGenerator, buy: bool, cells: &mut vector<u8>): (u64, u64) {
    if (buy) bonus(g, &Tables { lines: LINES, pay: PAY }, cells) else play(g, cells)
}
