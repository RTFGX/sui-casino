#[test_only]
module casino::affiliate_tests;

use casino::casino::{Self, House, AdminCap};
use casino::prism;
use casino::affiliate;
use casino::lp;
use casino::pool::Pool;
use casino::pool_tests;
use sui::coin::{Self, Coin};
use sui::random::Random;
use sui::sui::SUI;
use sui::test_scenario as ts;

const ADMIN: address = @0xA;
const PLAYER: address = @0xB;
const AFF: address = @0xC;
const OTHER: address = @0xD;

fun setup(): ts::Scenario { pool_tests::setup(4_000_000_000_000) }

#[test]
fun turnover_share_books_every_game_and_pays() {
    let mut s = setup();
    s.next_tx(PLAYER);
    {
        let mut h = s.take_shared<House>();
        casino::bind_referrer(&mut h, AFF, s.ctx());
        assert!(casino::referrer_of(&h, PLAYER) == option::some(AFF));
        ts::return_shared(h);
    };
    // an unreferred player does not count
    s.next_tx(OTHER);
    {
        let h = s.take_shared<House>();
        let mut p = s.take_shared<Pool<SUI>>();
        let r = s.take_shared<Random>();
        casino::dice(&h, &mut p, &r, coin::mint_for_testing<SUI>(100_000_000, s.ctx()), 50, s.ctx());
        ts::return_shared(h); ts::return_shared(p); ts::return_shared(r);
    };
    let mut i = 0u64;
    while (i < 60) {
        s.next_tx(PLAYER);
        let h = s.take_shared<House>();
        let mut p = s.take_shared<Pool<SUI>>();
        let r = s.take_shared<Random>();
        let b = coin::mint_for_testing<SUI>(100_000_000, s.ctx());
        if (i % 4 == 0) casino::coin_flip(&h, &mut p, &r, b, 1, s.ctx())
        else if (i % 4 == 1) casino::dice(&h, &mut p, &r, b, 30, s.ctx())
        else if (i % 4 == 2) casino::crash(&h, &mut p, &r, b, 300, s.ctx())
        else prism::spin(&h, &mut p, &r, b, s.ctx());
        ts::return_shared(h); ts::return_shared(p); ts::return_shared(r);
        i = i + 1;
    };
    // count what the player actually received
    s.next_tx(PLAYER);
    let mut won = 0;
    let ids = ts::ids_for_sender<Coin<SUI>>(&s);
    let mut k = 0;
    while (k < ids.length()) {
        let c = s.take_from_sender_by_id<Coin<SUI>>(ids[k]);
        won = won + c.value();
        s.return_to_sender(c);
        k = k + 1;
    };
    s.next_tx(AFF);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    let (players, _, _, _, _, _) = casino::affiliate_stats(&h, AFF);
    let (_, bets, wagered, won_by, claimable, claimed) = lp::affiliate_stats(&p, AFF, TURNOVER);
    assert!(players == 1 && bets == 60 && wagered == 6_000_000_000 && claimed == 0);
    assert!(won_by == won);
    // half of the edge, 45 table bets at 2% and 15 Prism spins at 4%
    let expected = (4_500_000_000 * 200 + 1_500_000_000 * 400) / 10000 / 2;
    assert!(claimable == expected);
    assert!(p.affiliates_owed() == claimable);
    // paid by the protocol, not by the depositors
    let bank = p.bank_value();
    lp::top_up_protocol(&mut p, coin::mint_for_testing<SUI>(claimable, s.ctx()));
    lp::claim_commission(&h, &mut p, s.ctx());
    assert!(p.bank_value() == bank && p.affiliates_owed() == 0 && p.protocol_value() == 0);
    let (_, _, _, _, c2, cl2) = lp::affiliate_stats(&p, AFF, TURNOVER);
    assert!(c2 == 0 && cl2 == claimable);
    ts::return_shared(h); ts::return_shared(p);
    s.next_tx(AFF);
    let c = s.take_from_sender<Coin<SUI>>();
    assert!(c.value() == claimable);
    s.return_to_sender(c);
    s.end();
}

#[test, expected_failure(abort_code = 100, location = affiliate)]
fun no_self_referral() {
    let mut s = setup();
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    casino::bind_referrer(&mut h, PLAYER, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = 101, location = affiliate)]
fun bound_once() {
    let mut s = setup();
    s.next_tx(PLAYER);
    let mut h = s.take_shared<House>();
    casino::bind_referrer(&mut h, AFF, s.ctx());
    casino::bind_referrer(&mut h, OTHER, s.ctx());
    abort 0
}

#[test, expected_failure(abort_code = 102, location = affiliate)]
fun nothing_to_claim() {
    let mut s = setup();
    s.next_tx(AFF);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    lp::claim_commission(&h, &mut p, s.ctx());
    abort 0
}

const REVSHARE: u8 = 0;
const TURNOVER: u8 = 1;

fun choose(s: &mut ts::Scenario, referrer: address, mode: u8) {
    s.next_tx(referrer);
    let mut h = s.take_shared<House>();
    casino::choose_affiliate_mode(&mut h, mode, s.ctx());
    ts::return_shared(h);
}

fun bind(s: &mut ts::Scenario, player: address, referrer: address) {
    s.next_tx(player);
    let mut h = s.take_shared<House>();
    casino::bind_referrer(&mut h, referrer, s.ctx());
    ts::return_shared(h);
}

/// Returns true if the player lost.
fun flip(s: &mut ts::Scenario, player: address, stake: u64): bool {
    s.next_tx(player);
    let h = s.take_shared<House>();
    let mut p = s.take_shared<Pool<SUI>>();
    let r = s.take_shared<Random>();
    let before = p.bank_value();
    casino::coin_flip(&h, &mut p, &r, coin::mint_for_testing<SUI>(stake, s.ctx()), 0, s.ctx());
    let lost = p.bank_value() > before;
    ts::return_shared(h); ts::return_shared(p); ts::return_shared(r);
    lost
}

fun claimable(s: &mut ts::Scenario, referrer: address, mode: u8): u64 {
    s.next_tx(referrer);
    let p = s.take_shared<Pool<SUI>>();
    let (_, _, _, _, c, _) = lp::affiliate_stats(&p, referrer, mode);
    ts::return_shared(p);
    c
}

/// Self-referral: a fresh player and a fresh referrer for every bet. Turnover
/// pays half of the edge on any result, RevShare the same but only on a loss.
#[test]
fun fresh_address_pairs_never_beat_the_edge() {
    let mut s = setup();
    let stake = 100_000_000;
    let mut i = 0u64;
    let mut losses = 0u64;
    while (i < 60) {
        let player = sui::address::from_u256(1000 + (i as u256));
        let referrer = sui::address::from_u256(5000 + (i as u256));
        let mode = if (i % 2 == 0) TURNOVER else REVSHARE;
        choose(&mut s, referrer, mode);
        bind(&mut s, player, referrer);
        let lost = flip(&mut s, player, stake);
        if (lost) losses = losses + 1;
        let expected = if (mode == TURNOVER || lost) stake / 100 else 0;
        assert!(claimable(&mut s, referrer, mode) == expected);
        i = i + 1;
    };
    assert!(losses > 0 && losses < 60);
    s.end();
}

/// The mode is fixed when a player is bound. Switching moves neither earlier
/// players nor their later bets.
#[test]
fun mode_switch_is_not_retroactive() {
    let mut s = setup();
    choose(&mut s, AFF, REVSHARE);
    bind(&mut s, PLAYER, AFF);
    choose(&mut s, AFF, TURNOVER);
    bind(&mut s, OTHER, AFF);
    let mut i = 0u64;
    while (i < 10) {
        flip(&mut s, PLAYER, 100_000_000);
        flip(&mut s, OTHER, 200_000_000);
        i = i + 1;
    };
    s.next_tx(AFF);
    let h = s.take_shared<House>();
    assert!(casino::player_affiliate_mode(&h, PLAYER) == REVSHARE);
    assert!(casino::player_affiliate_mode(&h, OTHER) == TURNOVER);
    let p = s.take_shared<Pool<SUI>>();
    let (_, b0, w0, _, _, _) = lp::affiliate_stats(&p, AFF, REVSHARE);
    assert!(b0 == 10 && w0 == 1_000_000_000);
    let (_, b1, w1, _, c1, _) = lp::affiliate_stats(&p, AFF, TURNOVER);
    assert!(b1 == 10 && w1 == 2_000_000_000 && c1 == 20_000_000);
    let (players, _, _, _, _, _) = casino::affiliate_stats(&h, AFF);
    assert!(players == 2);
    ts::return_shared(h); ts::return_shared(p);
    s.end();
}

/// New terms apply to new bets only.
#[test]
fun terms_change_keeps_accrued() {
    let mut s = setup();
    bind(&mut s, PLAYER, AFF);
    flip(&mut s, PLAYER, 100_000_000);
    s.next_tx(ADMIN);
    let mut h = s.take_shared<House>();
    let cap = s.take_from_sender<AdminCap>();
    casino::set_affiliate_terms(&cap, &mut h, 2500, 6000, 8000);
    s.return_to_sender(cap);
    ts::return_shared(h);
    assert!(claimable(&mut s, AFF, TURNOVER) == 1_000_000);
    flip(&mut s, PLAYER, 100_000_000);
    assert!(claimable(&mut s, AFF, TURNOVER) == 1_500_000);
    s.end();
}

#[test, expected_failure(abort_code = 103, location = affiliate)]
fun terms_are_limited() {
    let mut s = setup();
    s.next_tx(ADMIN);
    let mut h = s.take_shared<House>();
    let cap = s.take_from_sender<AdminCap>();
    casino::set_affiliate_terms(&cap, &mut h, 5001, 3000, 5000);
    abort 0
}

#[test, expected_failure(abort_code = 104, location = affiliate)]
fun unknown_mode() {
    let mut s = setup();
    choose(&mut s, AFF, 2);
    abort 0
}

/// Players bound before v9 stay on RevShare; both old ledgers are counted and
/// moved, and nothing is paid twice.
#[test]
fun old_ledgers_are_migrated() {
    let mut s = setup();
    s.next_tx(AFF);
    let mut h = s.take_shared<House>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000, s.ctx()), s.ctx());
    casino::legacy_affiliate_for_testing(&mut h, PLAYER, AFF, 1_000_000_000, 4_000_000);
    assert!(casino::player_affiliate_mode(&h, PLAYER) == REVSHARE);
    // limit 1% of 2 SUI turnover = 0.02, 0.004 already paid
    let (players, bets, wagered, _, c, claimed) = casino::affiliate_stats(&h, AFF);
    assert!(players == 2 && bets == 2 && wagered == 2_000_000_000);
    assert!(c == 16_000_000 && claimed == 4_000_000);
    casino::claim_commission(&mut h, s.ctx());
    let (players, _, wagered, _, c, claimed) = casino::affiliate_stats(&h, AFF);
    assert!(players == 2 && wagered == 2_000_000_000 && c == 0 && claimed == 20_000_000);
    ts::return_shared(h);
    flip(&mut s, PLAYER, 100_000_000);
    s.next_tx(AFF);
    let p = s.take_shared<Pool<SUI>>();
    let (_, bets, _, _, _, _) = lp::affiliate_stats(&p, AFF, REVSHARE);
    assert!(bets == 1);
    ts::return_shared(p);
    s.end();
}
