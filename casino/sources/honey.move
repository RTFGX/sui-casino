/// Honey Garden: 7 columns x 7 rows. 5+ equal symbols that touch pay as a
/// cluster and vanish, new ones fall in. A cell that keeps winning becomes a
/// honeycomb: x2 after the 2nd win on it, then doubled up to x32. The
/// honeycombs under a cluster add up and multiply it. 3+ bees start free spins
/// in which the honeycombs stay.
module casino::honey;

use casino::casino::House;
use casino::pool::Pool;
use casino::slot_kit::{Self as kit};
use sui::coin::Coin;
use sui::random::{Random, RandomGenerator, new_generator};

const GAME: u8 = 14;
const BEE: u8 = 7;
const CELLS: u64 = 49;
const MAX_TUMBLES: u64 = 30;
// <tables> written by tools/slots/seven/gen.mjs
const BASE: vector<u8> = vector[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7];
const FREE: vector<u8> = vector[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7];
const PAY: vector<u64> = vector[25, 35, 45, 60, 75, 120, 180, 300, 500, 800, 1500, 30, 40, 50, 65, 85, 140, 240, 350, 600, 1000, 2000, 40, 50, 60, 75, 100, 180, 300, 500, 800, 1500, 3000, 50, 60, 80, 100, 125, 220, 400, 700, 1200, 2000, 4000, 75, 100, 125, 150, 200, 350, 600, 1000, 1800, 3000, 6000, 100, 125, 150, 200, 250, 500, 1000, 1800, 3000, 5000, 8000, 150, 200, 300, 400, 500, 1000, 2000, 3500, 6000, 8000, 12000];
const SPINS: vector<u64> = vector[0, 0, 0, 10, 12, 15, 20, 30];
const MAX_SPOT: u8 = 6;
const BUY_SPINS: u64 = 12;
const FREE_CAP: u64 = 30;
/// House edge, rounded down.
const EDGE_BPS: u64 = 430;
const BUY_EDGE_BPS: u64 = 470;
// </tables>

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
    let (units, free) = bonus(&mut g, &PAY, BUY_SPINS, &mut cells);
    kit::close(house, pool, round, GAME, bet, kit::price(bet), cells, free, units, ctx);
}

fun play(g: &mut RandomGenerator, cells: &mut vector<u8>): (u64, u64) {
    let pay = PAY;
    let (units, bees) = one_spin(g, &BASE, &pay, &mut no_combs(), cells);
    if (bees < 3) return (units, 0);
    let spins = SPINS;
    let (won, free) = bonus(g, &pay, spins[bees], cells);
    (units + won, free)
}

fun bonus(g: &mut RandomGenerator, pay: &vector<u64>, spins: u64, cells: &mut vector<u8>): (u64, u64) {
    let table = FREE;
    let more = SPINS;
    let mut combs = no_combs();
    let mut units = 0;
    let mut left = spins.min(FREE_CAP);
    let mut done = 0;
    while (left > 0) {
        left = left - 1;
        done = done + 1;
        let (won, bees) = one_spin(g, &table, pay, &mut combs, cells);
        units = units + won;
        if (bees >= 3) left = kit::more_spins(left, more[bees], done, FREE_CAP);
    };
    (units, done)
}

/// Wins on each cell so far, column by column.
fun no_combs(): vector<u8> { vector::tabulate!(CELLS, |_| 0) }

/// One spin with its tumbles: (win, bees on the last screen, at most 7).
fun one_spin(g: &mut RandomGenerator, table: &vector<u8>, pay: &vector<u64>, combs: &mut vector<u8>, cells: &mut vector<u8>): (u64, u64) {
    let mut grid = vector[];
    let mut i = 0;
    while (i < CELLS) { grid.push_back(kit::draw(g, table, cells)); i = i + 1; };
    let mut units = 0;
    let mut k = 0;
    while (k < MAX_TUMBLES) {
        let (won, gone) = clusters(&grid, pay, combs);
        if (gone == 0) break;
        units = units + won;
        let mut c = 0;
        while (c < 7) {
            // survivors fall to the bottom, new symbols are drawn top row first
            if ((gone >> ((c * 8) as u8)) & 127 != 0) {
                let top = c * 7;
                let mut write = 7;
                let mut r = 7;
                while (r > 0) {
                    r = r - 1;
                    let at = top + r;
                    if ((gone >> ((c * 8 + r) as u8)) & 1 == 1) {
                        if (combs[at] < MAX_SPOT) *&mut combs[at] = combs[at] + 1;
                    } else {
                        write = write - 1;
                        *&mut grid[top + write] = grid[at];
                    };
                };
                let mut r = 0;
                while (r < write) { *&mut grid[top + r] = kit::draw(g, table, cells); r = r + 1; };
            };
            c = c + 1;
        };
        k = k + 1;
    };
    (units, kit::count(&grid, BEE).min(7))
}

/// Win of all clusters on the grid and their cells as bits (column * 8 + row).
fun clusters(grid: &vector<u8>, pay: &vector<u64>, combs: &vector<u8>): (u64, u64) {
    let mut masks = vector[0u64, 0, 0, 0, 0, 0, 0, 0];
    let mut bit = 1u64;
    let mut i = 0;
    while (i < CELLS) {
        let m = &mut masks[grid[i] as u64];
        *m = *m | bit;
        i = i + 1;
        bit = if (i % 7 == 0) bit << 2 else bit << 1;
    };
    let mut units = 0;
    let mut gone = 0u64;
    let mut s = 0;
    while (s < 7) {
        let mut b = masks[s];
        // a cell without an equal neighbour is in no cluster
        b = b & ((b << 1) | (b >> 1) | (b << 8) | (b >> 8));
        while (b != 0) {
            let mut q = b ^ (b & (b - 1));
            loop {
                let p = q;
                q = q | (((q << 1) | (q >> 1) | (q << 8) | (q >> 8)) & b);
                if (q == p) break;
            };
            b = b ^ q;
            let n = ones(q);
            if (n >= 5) {
                units = units + pay[s * 11 + n.min(15) - 5] * multiplier(q, combs);
                gone = gone | q;
            };
        };
        s = s + 1;
    };
    (units, gone)
}

fun multiplier(q: u64, combs: &vector<u8>): u64 {
    let mut sum = 0;
    let mut c = 0u8;
    while (c < 7) {
        let mut col = (q >> (c * 8)) & 127;
        let mut at = (c as u64) * 7;
        while (col != 0) {
            if (col & 1 == 1) {
                let n = combs[at];
                if (n > 1) sum = sum + (1 << (n - 1));
            };
            col = col >> 1;
            at = at + 1;
        };
        c = c + 1;
    };
    if (sum == 0) 1 else sum
}

/// Number of set bits.
fun ones(x: u64): u64 {
    let x = (x & 0x5555555555555555) + ((x >> 1) & 0x5555555555555555);
    let x = (x & 0x3333333333333333) + ((x >> 2) & 0x3333333333333333);
    let x = (x + (x >> 4)) & 0x0f0f0f0f0f0f0f0f;
    let x = x + (x >> 8);
    let x = x + (x >> 16);
    (x + (x >> 32)) & 127
}

#[test_only]
public fun play_for_testing(g: &mut RandomGenerator, buy: bool, cells: &mut vector<u8>): (u64, u64) {
    if (buy) bonus(g, &PAY, BUY_SPINS, cells) else play(g, cells)
}
