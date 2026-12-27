/// Pearl Diver: 5 reels x 3 rows, 10 lines. 3+ helmets start free spins where
/// pearls carry values and every diver (wild) on screen collects all of them.
/// Each 4th diver adds 10 spins and raises the collection to x2, x3 and x10.
module casino::pearl;

use casino::casino::House;
use casino::pool::Pool;
use casino::slot_kit::{Self as kit};
use sui::coin::Coin;
use sui::random::{Random, RandomGenerator, new_generator};

const GAME: u8 = 13;
const PEARL: u8 = 9;
const HELMET: u8 = 10;
const DIVER: u8 = 11;
/// A line of five divers pays as five chests.
const CHEST: u8 = 8;
// <tables> written by tools/slots/seven/gen.mjs
const LINES: vector<u8> = vector[1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 2, 2, 2, 2, 2, 0, 1, 2, 1, 0, 2, 1, 0, 1, 2, 1, 0, 0, 0, 1, 1, 2, 2, 2, 1, 0, 0, 1, 2, 2, 2, 2, 1, 0, 0, 1, 0, 1, 2, 1];
const PAY: vector<u64> = vector[0, 0, 0, 100, 500, 2000, 0, 0, 0, 100, 500, 2000, 0, 0, 0, 100, 500, 2000, 0, 0, 0, 250, 1000, 3000, 0, 0, 0, 300, 1000, 3000, 0, 0, 0, 600, 2500, 8000, 0, 0, 0, 1000, 3500, 10000, 0, 0, 0, 1500, 5000, 15000, 0, 0, 150, 2000, 8000, 40000, 0, 0, 0, 750, 2500, 8000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const BASE: vector<u8> = vector[0, 2, 1, 5, 4, 3, 0, 2, 1, 7, 6, 0, 3, 4, 1, 2, 10, 5, 0, 3, 1, 4, 2, 9, 9, 0, 1, 6, 3, 5, 2, 4, 0, 8, 7, 1, 2, 3, 0, 4, 1, 5, 2, 6, 0, 3, 1, 10, 4, 0, 2, 3, 1, 7, 5, 9, 9, 0, 2, 4, 1, 6, 3, 8, 0, 3, 2, 1, 6, 4, 5, 0, 3, 2, 1, 0, 4, 1, 7, 2, 3, 8, 5, 0, 6, 1, 10, 2, 4, 3, 0, 1, 2, 9, 9, 5, 0, 4, 3, 1, 6, 7, 2, 0, 3, 1, 4, 5, 2, 0, 1, 3, 8, 4, 0, 2, 6, 1, 10, 3, 5, 0, 7, 2, 4, 1, 9, 9, 1, 4, 0, 3, 2, 1, 7, 0, 6, 5, 4, 3, 2, 1, 0, 2, 9, 9, 3, 1, 4, 0, 5, 6, 2, 1, 8, 3, 0, 7, 4, 10, 2, 1, 0, 5, 3, 4, 1, 2, 0, 6, 3, 1, 2, 0, 4, 5, 7, 9, 9, 3, 1, 0, 2, 4, 6, 1, 8, 3, 0, 5, 2, 10, 0, 2, 1, 5, 4, 3, 0, 2, 1, 0, 6, 7, 3, 8, 4, 1, 2, 5, 10, 0, 3, 1, 4, 2, 0, 9, 9, 1, 6, 3, 2, 5, 4, 0, 7, 1, 2, 3, 0, 4, 1, 5, 2, 0, 6, 3, 8, 1, 4, 10, 0, 2, 3, 1, 5, 7, 0, 2, 9, 9, 4, 1, 6, 3, 1, 0, 3, 2, 6, 1, 4, 5, 0, 3, 2, 1, 9, 9, 0, 4, 2, 3, 7, 1, 5, 0, 8, 6, 2, 4, 1, 3, 10, 0, 2, 1, 5, 0, 3, 4, 6, 1, 2, 7, 0, 3, 4, 1, 9, 9, 2, 5, 0, 3, 1, 4, 0, 2, 8, 6, 1, 3, 10, 5, 0, 2, 7, 4];
const FREE: vector<u8> = vector[2, 1, 0, 4, 3, 6, 2, 7, 5, 1, 0, 9, 9, 9, 3, 4, 2, 0, 8, 1, 6, 3, 5, 2, 0, 4, 1, 7, 0, 3, 2, 6, 9, 9, 9, 1, 4, 5, 0, 8, 2, 3, 1, 6, 0, 4, 2, 5, 1, 3, 7, 0, 9, 9, 9, 11, 2, 4, 6, 1, 3, 0, 8, 5, 0, 3, 2, 1, 5, 4, 0, 8, 3, 6, 2, 1, 7, 0, 4, 9, 9, 9, 5, 2, 3, 1, 0, 6, 2, 4, 3, 1, 11, 0, 8, 5, 2, 7, 6, 0, 1, 3, 4, 9, 9, 9, 2, 0, 5, 1, 3, 6, 4, 0, 2, 8, 1, 3, 5, 7, 0, 2, 4, 9, 9, 9, 1, 6, 1, 4, 0, 3, 2, 6, 5, 9, 9, 9, 1, 0, 2, 3, 4, 8, 1, 6, 0, 7, 11, 2, 5, 3, 4, 1, 0, 2, 9, 9, 9, 6, 3, 1, 4, 5, 0, 8, 2, 3, 7, 1, 0, 6, 2, 4, 5, 3, 1, 0, 9, 9, 9, 11, 2, 4, 6, 8, 1, 3, 0, 5, 2, 7, 2, 5, 1, 0, 4, 3, 6, 2, 7, 1, 0, 9, 9, 9, 3, 4, 5, 2, 0, 1, 8, 6, 3, 2, 0, 4, 1, 5, 7, 0, 3, 2, 6, 1, 9, 9, 9, 4, 0, 8, 2, 5, 3, 1, 6, 0, 4, 2, 1, 3, 7, 0, 5, 9, 9, 9, 2, 4, 1, 6, 11, 3, 0, 8, 0, 3, 6, 2, 1, 5, 4, 0, 8, 3, 2, 1, 0, 6, 7, 4, 5, 2, 9, 9, 9, 3, 1, 0, 2, 6, 4, 1, 3, 0, 5, 8, 11, 2, 0, 1, 7, 3, 4, 9, 9, 9, 6, 2, 0, 5, 1, 3, 4, 0, 2, 1, 8, 6, 3, 5, 0, 7, 2, 4, 1, 9, 9, 9];
const SPINS: vector<u64> = vector[0, 0, 0, 10, 15, 20];
const VAL: vector<u64> = vector[100, 200, 300, 500, 1000, 1500, 3000, 20000];
const VAL_T: vector<u8> = vector[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 7];
const LEVEL: vector<u64> = vector[1, 2, 3, 10];
const BUY_SPINS: u64 = 12;
/// House edge, rounded down.
const EDGE_BPS: u64 = 370;
const BUY_EDGE_BPS: u64 = 580;
// </tables>

public struct Tables has drop { lines: vector<u8>, pay: vector<u64>, free: vector<u8>, val: vector<u64>, val_t: vector<u8>, level: vector<u64> }

fun tables(): Tables { Tables { lines: LINES, pay: PAY, free: FREE, val: VAL, val_t: VAL_T, level: LEVEL } }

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
    let (units, free) = bonus(&mut g, &tables(), BUY_SPINS, &mut cells);
    kit::close(house, pool, round, GAME, bet, kit::price(bet), cells, free, units, ctx);
}

fun play(g: &mut RandomGenerator, cells: &mut vector<u8>): (u64, u64) {
    let t = tables();
    let grid = kit::spin_reels(g, &BASE, cells);
    let units = kit::line_wins(&grid, &t.lines, &t.pay, DIVER, CHEST);
    let helmets = kit::count(&grid, HELMET).min(5);
    if (helmets < 3) return (units, 0);
    let spins = SPINS;
    let (won, free) = bonus(g, &t, spins[helmets], cells);
    (units + won, free)
}

fun bonus(g: &mut RandomGenerator, t: &Tables, spins: u64, cells: &mut vector<u8>): (u64, u64) {
    let mut units = 0;
    let mut left = spins;
    let mut done = 0;
    let mut divers = 0;
    let mut level = 0;
    while (left > 0) {
        left = left - 1;
        done = done + 1;
        let grid = kit::spin_reels(g, &t.free, cells);
        units = units + kit::line_wins(&grid, &t.lines, &t.pay, DIVER, CHEST);
        let mut now = 0;
        let mut value = 0;
        let mut i = 0;
        while (i < 15) {
            let s = grid[i];
            if (s == DIVER) now = now + 1
            else if (s == PEARL) value = value + t.val[kit::draw(g, &t.val_t, cells) as u64];
            i = i + 1;
        };
        units = units + now * value * t.level[level];
        divers = divers + now;
        // the next ten spins start when the current ones are over
        if (left == 0 && level < 3 && divers >= 4 * (level + 1)) {
            level = level + 1;
            left = 10;
        };
    };
    (units, done)
}

#[test_only]
public fun play_for_testing(g: &mut RandomGenerator, buy: bool, cells: &mut vector<u8>): (u64, u64) {
    if (buy) bonus(g, &tables(), BUY_SPINS, cells) else play(g, cells)
}
