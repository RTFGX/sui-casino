/// Sky Oracle: 6 columns x 5 rows, pays anywhere for 8+ equal symbols.
/// Winning symbols vanish and new ones fall in (tumbles). Orbs carry
/// multipliers (2x-500x) that multiply the spin win. 4+ Oracle scatters give
/// 15 free spins where every orb that lands in a winning spin adds to a total
/// multiplier. Whole round in one transaction with Sui randomness.
/// RTP 95.9% ±0.1% (6e8 simulated rounds, tools/slots/oracle.c).
module casino::oracle;

use casino::casino::{Self, House};
use casino::pool::Pool;
use sui::coin::Coin;
use sui::event;
use sui::random::{Random, RandomGenerator, new_generator};

const COLS: u64 = 6;
const ROWS: u64 = 5;
const SCATTER: u8 = 9;
const ORB: u8 = 10;
/// House edge, rounded down (RTP 95.9%).
const EDGE_BPS: u64 = 400;
/// in 1/100 of the bet: 5000x
const MAX_UNITS: u64 = 500_000;
const FREE_SPINS: u64 = 15;
const RETRIGGER: u64 = 5;
const MAX_FREE: u64 = 50;
const MAX_TUMBLES: u64 = 30;

/// Cumulative cell weights, codes 0..8 symbols, 9 scatter, 10..24 orbs.
const CUM_BASE: vector<u64> = vector[145, 280, 403, 513, 610, 694, 767, 830, 883, 899, 902, 905, 907, 909, 910, 911, 912, 913, 913, 913, 913, 913, 913, 913, 913];
const CUM_FREE: vector<u64> = vector[161, 310, 443, 553, 645, 722, 787, 843, 889, 899, 909, 917, 924, 930, 935, 939, 942, 945, 947, 949, 950, 951, 952, 952, 952];
/// Pays in 1/100 of the bet for 8-9, 10-11, 12+ symbols, [symbol * 3 + tier].
const PAY: vector<u64> = vector[25,75,200, 40,90,400, 50,100,500, 80,120,800, 100,150,1000, 150,200,1200, 200,500,1500, 250,1000,2500, 1000,2500,5000];
/// Scatter pays (1/100 bet) by count 0..6+.
const SCAT: vector<u64> = vector[0, 0, 0, 0, 300, 500, 10000];
const MULT: vector<u64> = vector[2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 50, 100, 250, 500];

/// One round. `cells` = every cell drawn, in order (30 per spin, then the
/// refills of each tumble column by column, top row first); the site replays
/// the round from it. `free` = free spins played.
public struct OracleSpin has copy, drop {
    player: address,
    bet: u64,
    cells: vector<u8>,
    free: u64,
    units: u64,
    payout: u64,
    capped: bool,
}

public struct Tables has drop { base: vector<u64>, free: vector<u64>, pay: vector<u64>, scat: vector<u64>, mult: vector<u64> }

fun tables(): Tables { Tables { base: CUM_BASE, free: CUM_FREE, pay: PAY, scat: SCAT, mult: MULT } }

entry fun spin<T>(house: &House, pool: &mut Pool<T>, r: &Random, bet: Coin<T>, ctx: &mut TxContext) {
    let amount = bet.value();
    let round = casino::open(house, pool, bet, 1, EDGE_BPS);
    let cap = round.round_cap();
    let mut g = new_generator(r, ctx);
    let t = tables();
    let mut cells = vector[];
    let (pay, msum, sc) = play(&mut g, &t, &t.base, &mut cells);
    let mut units = if (pay > 0 && msum > 0) pay * msum else pay;
    units = units + t.scat[if (sc > 6) 6 else sc];
    let mut free = 0;
    if (sc >= 4) {
        let mut left = FREE_SPINS;
        let mut total_mult = 0;
        while (left > 0) {
            left = left - 1;
            free = free + 1;
            let (p, m, s) = play(&mut g, &t, &t.free, &mut cells);
            if (p > 0 && m > 0) total_mult = total_mult + m;
            if (p > 0) units = units + p * (if (total_mult > 0) total_mult else 1);
            units = units + t.scat[if (s > 6) 6 else s];
            if (s >= 3 && free + left + RETRIGGER <= MAX_FREE) left = left + RETRIGGER;
        };
    };
    if (units > MAX_UNITS) units = MAX_UNITS;
    let full = ((amount as u128) * (units as u128) / 100) as u64;
    let payout = if (full > cap) cap else full;
    casino::close(house, pool, round, payout, ctx);
    event::emit(OracleSpin { player: ctx.sender(), bet: amount, cells, free, units, payout, capped: payout < full });
}

fun draw(g: &mut RandomGenerator, cum: &vector<u64>, cells: &mut vector<u8>): u8 {
    let x = g.generate_u64_in_range(0, cum[24] - 1);
    let mut k = 0;
    while (x >= cum[k]) k = k + 1;
    cells.push_back(k as u8);
    k as u8
}

/// One spin with all its tumbles: (pay before multipliers, sum of orbs left
/// on screen, scatters on the first screen).
fun play(g: &mut RandomGenerator, t: &Tables, cum: &vector<u64>, cells: &mut vector<u8>): (u64, u64, u64) {
    let mut grid = vector[];
    let mut i = 0;
    let mut sc = 0;
    while (i < COLS * ROWS) {
        let v = draw(g, cum, cells);
        if (v == SCATTER) sc = sc + 1;
        grid.push_back(v);
        i = i + 1;
    };
    let mut pay = 0;
    let mut k = 0;
    while (k < MAX_TUMBLES) {
        let mut cnt = vector[0u64, 0, 0, 0, 0, 0, 0, 0, 0];
        let mut i = 0;
        while (i < COLS * ROWS) { let v = grid[i]; if (v < SCATTER) *&mut cnt[v as u64] = cnt[v as u64] + 1; i = i + 1; };
        let mut rm = vector[false, false, false, false, false, false, false, false, false];
        let mut any = false;
        let mut s = 0;
        while (s < 9) {
            let n = cnt[s];
            if (n >= 8) {
                any = true;
                *&mut rm[s] = true;
                pay = pay + t.pay[s * 3 + (if (n >= 12) 2 else if (n >= 10) 1 else 0)];
            };
            s = s + 1;
        };
        if (!any) break;
        let mut c = 0;
        while (c < COLS) {
            // survivors keep their order and fall to the bottom
            let mut keep = vector[];
            let mut r = ROWS;
            while (r > 0) {
                r = r - 1;
                let v = grid[c * ROWS + r];
                if (!(v < SCATTER && rm[v as u64])) keep.push_back(v);
            };
            let n = keep.length();
            let miss = ROWS - n;
            let mut j = 0;
            while (j < n) { *&mut grid[c * ROWS + ROWS - 1 - j] = keep[j]; j = j + 1; };
            let mut r = 0;
            while (r < miss) { *&mut grid[c * ROWS + r] = draw(g, cum, cells); r = r + 1; };
            c = c + 1;
        };
        k = k + 1;
    };
    let mut m = 0;
    let mut i = 0;
    while (i < COLS * ROWS) { let v = grid[i]; if (v >= ORB) m = m + t.mult[(v - ORB) as u64]; i = i + 1; };
    (pay, m, sc)
}
