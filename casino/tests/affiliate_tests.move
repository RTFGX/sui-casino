#[test_only]
module casino::affiliate_tests;

use casino::casino::{Self, House};
use casino::prism;
use casino::affiliate;
use sui::coin::{Self, Coin};
use sui::random::{Self, Random};
use sui::sui::SUI;
use sui::test_scenario as ts;

const ADMIN: address = @0xA;
const PLAYER: address = @0xB;
const AFF: address = @0xC;
const OTHER: address = @0xD;

fun setup(): ts::Scenario {
    let mut s = ts::begin(@0x0);
    random::create_for_testing(s.ctx());
    s.next_tx(ADMIN);
    casino::init_for_testing(s.ctx());
    s.next_tx(ADMIN);
    let mut h = s.take_shared<House>();
    casino::fund(&mut h, coin::mint_for_testing<SUI>(1_000_000_000_000, s.ctx()), s.ctx());
    ts::return_shared(h);
    s
}

#[test]
fun revshare_books_every_game_and_pays() {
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
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        casino::dice(&mut h, &r, coin::mint_for_testing<SUI>(100_000_000, s.ctx()), 50, s.ctx());
        ts::return_shared(h); ts::return_shared(r);
    };
    let mut i = 0u64;
    while (i < 60) {
        s.next_tx(PLAYER);
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        let b = coin::mint_for_testing<SUI>(100_000_000, s.ctx());
        if (i % 4 == 0) casino::coin_flip(&mut h, &r, b, 1, s.ctx())
        else if (i % 4 == 1) casino::dice(&mut h, &r, b, 30, s.ctx())
        else if (i % 4 == 2) casino::crash(&mut h, &r, b, 300, s.ctx())
        else prism::spin(&mut h, &r, b, s.ctx());
        ts::return_shared(h); ts::return_shared(r);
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
    let mut h = s.take_shared<House>();
    let (players, bets, wagered, won_by, claimable, claimed) = casino::affiliate_stats(&h, AFF);
    assert!(players == 1 && bets == 60 && wagered == 6_000_000_000 && claimed == 0);
    assert!(won_by == won);
    let share = if (wagered > won) (wagered - won) * 3000 / 10000 else 0;
    // cap: half of the edge, 45 table bets at 2% and 15 Prism spins at 4%
    let cap = (4_500_000_000 * 200 + 1_500_000_000 * 400) / 10000 / 2;
    let expected = share.min(cap);
    assert!(claimable == expected);
    if (claimable > 0) {
        casino::claim_commission(&mut h, s.ctx());
        let (_, _, _, _, c2, cl2) = casino::affiliate_stats(&h, AFF);
        assert!(c2 == 0 && cl2 == claimable);
        ts::return_shared(h);
        s.next_tx(AFF);
        let c = s.take_from_sender<Coin<SUI>>();
        assert!(c.value() == claimable);
        s.return_to_sender(c);
    } else ts::return_shared(h);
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
    let mut h = s.take_shared<House>();
    casino::claim_commission(&mut h, s.ctx());
    abort 0
}

/// Self-referral through fresh addresses: every round a new player is bound
/// to a new referrer and places one bet. Whatever the result, the commission
/// is at most half of the 2% edge (before the cap a loss gave back 30%).
#[test]
fun self_referral_never_beats_the_edge() {
    let mut s = setup();
    let stake = 100_000_000;
    let mut i = 0u64;
    let mut losses = 0u64;
    while (i < 40) {
        let player = sui::address::from_u256(1000 + (i as u256));
        let referrer = sui::address::from_u256(5000 + (i as u256));
        s.next_tx(player);
        let mut h = s.take_shared<House>();
        let r = s.take_shared<Random>();
        let before = casino::bank_value(&h);
        casino::bind_referrer(&mut h, referrer, s.ctx());
        casino::coin_flip(&mut h, &r, coin::mint_for_testing<SUI>(stake, s.ctx()), 0, s.ctx());
        let lost = casino::bank_value(&h) > before;
        let (_, _, _, _, claimable, _) = casino::affiliate_stats(&h, referrer);
        if (lost) { losses = losses + 1; assert!(claimable == stake / 100) } else assert!(claimable == 0);
        ts::return_shared(h); ts::return_shared(r);
        i = i + 1;
    };
    assert!(losses > 0 && losses < 40);
    s.end();
}

/// A v7 ledger is counted, capped and moved to the new layout on claim.
#[test]
fun v7_ledger_is_migrated() {
    let mut s = setup();
    s.next_tx(AFF);
    let mut h = s.take_shared<House>();
    casino::legacy_ledger_for_testing(&mut h, AFF, 1_000_000_000, 4_000_000);
    // 30% would be 0.3 SUI, the cap is 1% of turnover = 0.01, 0.004 claimed
    let (players, bets, wagered, _, claimable, claimed) = casino::affiliate_stats(&h, AFF);
    assert!(players == 1 && bets == 1 && wagered == 1_000_000_000);
    assert!(claimable == 6_000_000 && claimed == 4_000_000);
    casino::claim_commission(&mut h, s.ctx());
    let (players, _, wagered, _, claimable, claimed) = casino::affiliate_stats(&h, AFF);
    assert!(players == 1 && wagered == 1_000_000_000 && claimable == 0 && claimed == 10_000_000);
    ts::return_shared(h);
    s.end();
}
