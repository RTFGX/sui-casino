/// Affiliate program, fully on-chain. A player is bound once and for ever to
/// the address that referred them (the `?ref=<address>` link on the site).
/// From then on every bet of that player is booked to the referrer, who
/// claims the commission from the house bank at any time.
///
/// The referrer chooses how to be paid:
///
/// - TURNOVER (default): every bet earns stake x house edge x share. The
///   result does not matter, so a winning high roller never puts the
///   referrer in the minus.
/// - REVSHARE: a share of the net losses of the players, with lifetime
///   negative carry-over, limited to a part of the theoretical margin
///   (stake x house edge). Commission above the limit is not lost, it unlocks
///   as turnover grows.
///
/// The mode is copied to the player when they are bound and never changes for
/// that player. A referrer can switch at any time, but only for players who
/// come later: otherwise they would take RevShare while players lose and jump
/// to turnover when somebody wins. The two modes have separate ledgers, so a
/// RevShare minus does not eat turnover commission.
///
/// In both modes lifetime commission stays below the house edge of the bets.
/// This must hold: a player can always refer themselves through a second
/// address. With an unlimited RevShare a cheater places one bet per pair of
/// fresh addresses, takes the share back if it loses and drops both if it
/// wins, which turned a 2% house edge into a ~13% player edge (package v7).
///
/// Bindings, modes and terms are dynamic fields on the House object and hold for
/// all coins. The ledgers are dynamic fields on the pool of each coin (since
/// v11; House still has the SUI ledgers of earlier versions). Commission is paid
/// from the protocol's part of that pool, never from the depositors' bank.
/// This module only keeps the books; the public functions are in
/// `casino::casino` and `casino::lp`.
module casino::affiliate;

use sui::dynamic_field as df;
use sui::event;

const ESelfReferral: u64 = 100;
const EAlreadyBound: u64 = 101;
const ENothingToClaim: u64 = 102;
const EBadShare: u64 = 103;
const EBadMode: u64 = 104;

const REVSHARE: u8 = 0;
const TURNOVER: u8 = 1;

/// Default terms: 50% of the house edge on turnover; RevShare 30% of net
/// losses, limited to 50% of the theoretical margin.
const DEFAULT_TURNOVER_BPS: u64 = 5000;
const DEFAULT_REV_BPS: u64 = 3000;
const DEFAULT_REV_LIMIT_BPS: u64 = 5000;
/// Hard limits for the admin. Keep all of them below 100% (see above).
const MAX_TURNOVER_BPS: u64 = 5000;
const MAX_REV_BPS: u64 = 7000;
const MAX_REV_LIMIT_BPS: u64 = 8000;

const BPS: u128 = 10_000;
/// Edge assumed for bets booked by package v7, which did not store it (2%).
const LEGACY_EDGE_BPS: u128 = 200;
/// RevShare limit of packages v7 and v8.
const LEGACY_LIMIT_BPS: u128 = 5000;

/// Dynamic field keys on House.
public struct TermsKey has copy, drop, store {}
public struct RefKey has copy, drop, store { player: address }
/// Mode the referrer chose for future players.
public struct ChoiceKey has copy, drop, store { referrer: address }
/// Mode fixed for a player when bound. Players bound before v9 have none and
/// stay on REVSHARE.
public struct ModeKey has copy, drop, store { player: address }
public struct RevKey has copy, drop, store { referrer: address }
public struct TurnoverKey has copy, drop, store { referrer: address }

public struct Terms has copy, store, drop { turnover_bps: u64, rev_bps: u64, rev_limit_bps: u64 }

/// RevShare ledger. Counters only grow (no signed integers in Move):
/// commission = min(plus - minus, limit) - claimed.
/// `plus` and `minus` are in MIST x bps, `limit` in MIST x bps x bps.
public struct RevLedger has copy, store, drop {
    players: u64,
    bets: u64,
    wagered: u64,
    won_by_players: u64,
    plus: u128,
    minus: u128,
    limit: u128,
    claimed: u64,
}

/// Turnover ledger. `accrued` is in MIST x bps x bps. `won_by_players` is
/// information, it does not affect the commission.
public struct TurnoverLedger has copy, store, drop {
    players: u64,
    bets: u64,
    wagered: u64,
    won_by_players: u64,
    accrued: u128,
    claimed: u64,
}

// === Layouts of packages v7 and v8, moved to RevLedger on the first write ===

public struct ConfigKey has copy, drop, store {}
public struct Config has store, drop { bps: u64 }
public struct LedgerKey has copy, drop, store { referrer: address }
public struct LedgerV2Key has copy, drop, store { referrer: address }

public struct Ledger has store, drop {
    players: u64,
    bets: u64,
    wagered: u64,
    won_by_players: u64,
    plus: u128,
    minus: u128,
    claimed: u64,
}

public struct LedgerV2 has copy, store, drop {
    players: u64,
    bets: u64,
    wagered: u64,
    won_by_players: u64,
    plus: u128,
    minus: u128,
    margin: u128,
    claimed: u64,
}

public struct ReferrerBound has copy, drop { player: address, referrer: address }
public struct PlayerModeFixed has copy, drop { player: address, referrer: address, mode: u8 }
public struct ModeChosen has copy, drop { referrer: address, mode: u8 }
public struct CommissionClaimed has copy, drop { referrer: address, amount: u64 }
/// Not emitted since v9 (see TermsChanged).
public struct ShareChanged has copy, drop { bps: u64 }
public struct TermsChanged has copy, drop { turnover_bps: u64, rev_bps: u64, rev_limit_bps: u64 }

// === Player side ===

public(package) fun bind(uid: &mut UID, player: address, referrer: address) {
    assert!(player != referrer, ESelfReferral);
    assert!(!df::exists(uid, RefKey { player }), EAlreadyBound);
    df::add(uid, RefKey { player }, referrer);
    let mode = chosen_mode(uid, referrer);
    df::add(uid, ModeKey { player }, mode);
    if (mode == TURNOVER) {
        let l = turnover_mut(uid, referrer);
        l.players = l.players + 1;
    } else {
        let l = rev_mut(uid, referrer);
        l.players = l.players + 1;
    };
    event::emit(ReferrerBound { player, referrer });
    event::emit(PlayerModeFixed { player, referrer, mode });
}

// === Referrer side ===

/// Mode for players bound from now on; earlier players keep theirs.
public(package) fun choose_mode(uid: &mut UID, referrer: address, mode: u8) {
    assert!(mode == REVSHARE || mode == TURNOVER, EBadMode);
    if (df::exists(uid, ChoiceKey { referrer })) *df::borrow_mut(uid, ChoiceKey { referrer }) = mode
    else df::add(uid, ChoiceKey { referrer }, mode);
    event::emit(ModeChosen { referrer, mode });
}

/// Marks the claimable commission of `referrer` (both modes, `max` at most) as
/// claimed and returns it; the caller pays it.
public(package) fun take_claimable(uid: &mut UID, referrer: address, max: u64): u64 {
    let from_turnover = turnover_claimable(&turnover(uid, referrer)).min(max);
    let from_rev = rev_claimable(&rev(uid, referrer)).min(max - from_turnover);
    let amount = from_rev + from_turnover;
    assert!(amount > 0, ENothingToClaim);
    if (from_rev > 0) {
        let l = rev_mut(uid, referrer);
        l.claimed = l.claimed + from_rev;
    };
    if (from_turnover > 0) {
        let l = turnover_mut(uid, referrer);
        l.claimed = l.claimed + from_turnover;
    };
    event::emit(CommissionClaimed { referrer, amount });
    amount
}

// === Admin ===

/// Applies to new bets only; commission already accrued does not change.
public(package) fun set_terms(uid: &mut UID, turnover_bps: u64, rev_bps: u64, rev_limit_bps: u64) {
    assert!(turnover_bps <= MAX_TURNOVER_BPS && rev_bps <= MAX_REV_BPS && rev_limit_bps <= MAX_REV_LIMIT_BPS, EBadShare);
    let t = Terms { turnover_bps, rev_bps, rev_limit_bps };
    if (df::exists(uid, TermsKey {})) *df::borrow_mut(uid, TermsKey {}) = t
    else df::add(uid, TermsKey {}, t);
    event::emit(TermsChanged { turnover_bps, rev_bps, rev_limit_bps });
}

// === Views ===

/// (turnover share of the edge, RevShare of net losses, RevShare limit as a
/// share of the theoretical margin), in basis points.
public(package) fun terms(uid: &UID): (u64, u64, u64) {
    if (df::exists(uid, TermsKey {})) {
        let t: &Terms = df::borrow(uid, TermsKey {});
        (t.turnover_bps, t.rev_bps, t.rev_limit_bps)
    } else (DEFAULT_TURNOVER_BPS, DEFAULT_REV_BPS, DEFAULT_REV_LIMIT_BPS)
}

public(package) fun referrer_of(uid: &UID, player: address): Option<address> {
    if (df::exists(uid, RefKey { player })) option::some(*df::borrow(uid, RefKey { player }))
    else option::none()
}

public(package) fun chosen_mode(uid: &UID, referrer: address): u8 {
    if (df::exists(uid, ChoiceKey { referrer })) *df::borrow(uid, ChoiceKey { referrer }) else TURNOVER
}

/// Mode of a bound player.
public(package) fun player_mode(uid: &UID, player: address): u8 {
    if (df::exists(uid, ModeKey { player })) *df::borrow(uid, ModeKey { player }) else REVSHARE
}

/// (players, bets, wagered, won_by_players, claimable, claimed) of one mode
public(package) fun stats(uid: &UID, referrer: address, mode: u8): (u64, u64, u64, u64, u64, u64) {
    if (mode == TURNOVER) {
        let l = turnover(uid, referrer);
        (l.players, l.bets, l.wagered, l.won_by_players, turnover_claimable(&l), l.claimed)
    } else {
        let l = rev(uid, referrer);
        (l.players, l.bets, l.wagered, l.won_by_players, rev_claimable(&l), l.claimed)
    }
}

// === Hook called by the pool ===

/// Books a settled bet in `ledgers` (the pool's UID); `registry` is House's UID.
/// `edge_bps` is the house edge of the game (never more than the real one).
/// Returns the claimable commission of this ledger before and after the bet.
/// Does nothing for players without a referrer.
public(package) fun record(
    registry: &UID,
    ledgers: &mut UID,
    player: address,
    stake: u64,
    payout: u64,
    edge_bps: u64,
): (u64, u64) {
    if (!df::exists(registry, RefKey { player })) return (0, 0);
    let referrer: address = *df::borrow(registry, RefKey { player });
    let (turnover_bps, rev_bps, rev_limit_bps) = terms(registry);
    let margin = (stake as u128) * (edge_bps as u128);
    if (player_mode(registry, player) == TURNOVER) {
        let l = turnover_mut(ledgers, referrer);
        let before = turnover_claimable(l);
        l.bets = l.bets + 1;
        l.wagered = l.wagered + stake;
        l.accrued = l.accrued + margin * (turnover_bps as u128);
        l.won_by_players = l.won_by_players + payout;
        (before, turnover_claimable(l))
    } else {
        let l = rev_mut(ledgers, referrer);
        let before = rev_claimable(l);
        l.bets = l.bets + 1;
        l.wagered = l.wagered + stake;
        l.plus = l.plus + (stake as u128) * (rev_bps as u128);
        l.limit = l.limit + margin * (rev_limit_bps as u128);
        l.won_by_players = l.won_by_players + payout;
        l.minus = l.minus + (payout as u128) * (rev_bps as u128);
        (before, rev_claimable(l))
    }
}

// === Ledgers ===

fun turnover_claimable(l: &TurnoverLedger): u64 {
    ((l.accrued / BPS / BPS) as u64) - l.claimed
}

fun rev_claimable(l: &RevLedger): u64 {
    if (l.plus <= l.minus) return 0;
    let share = (l.plus - l.minus) / BPS;
    let earned = share.min(l.limit / BPS / BPS) as u64;
    if (earned <= l.claimed) 0 else earned - l.claimed
}

fun turnover(uid: &UID, referrer: address): TurnoverLedger {
    if (df::exists(uid, TurnoverKey { referrer })) *df::borrow(uid, TurnoverKey { referrer })
    else TurnoverLedger { players: 0, bets: 0, wagered: 0, won_by_players: 0, accrued: 0, claimed: 0 }
}

fun turnover_mut(uid: &mut UID, referrer: address): &mut TurnoverLedger {
    if (!df::exists(uid, TurnoverKey { referrer })) {
        let l = turnover(uid, referrer);
        df::add(uid, TurnoverKey { referrer }, l);
    };
    df::borrow_mut(uid, TurnoverKey { referrer })
}

/// Current RevShare ledger, including v7 and v8 ledgers not moved yet.
fun rev(uid: &UID, referrer: address): RevLedger {
    let mut l = if (df::exists(uid, RevKey { referrer })) *df::borrow(uid, RevKey { referrer })
    else RevLedger { players: 0, bets: 0, wagered: 0, won_by_players: 0, plus: 0, minus: 0, limit: 0, claimed: 0 };
    if (df::exists(uid, LedgerKey { referrer })) {
        let o: &Ledger = df::borrow(uid, LedgerKey { referrer });
        let margin = (o.wagered as u128) * LEGACY_EDGE_BPS;
        l.add_old(o.players, o.bets, o.wagered, o.won_by_players, o.plus, o.minus, margin, o.claimed);
    };
    if (df::exists(uid, LedgerV2Key { referrer })) {
        let o: &LedgerV2 = df::borrow(uid, LedgerV2Key { referrer });
        l.add_old(o.players, o.bets, o.wagered, o.won_by_players, o.plus, o.minus, o.margin, o.claimed);
    };
    l
}

fun rev_mut(uid: &mut UID, referrer: address): &mut RevLedger {
    let has_v7 = df::exists(uid, LedgerKey { referrer });
    let has_v8 = df::exists(uid, LedgerV2Key { referrer });
    if (has_v7 || has_v8 || !df::exists(uid, RevKey { referrer })) {
        let merged = rev(uid, referrer);
        if (has_v7) { let _: Ledger = df::remove(uid, LedgerKey { referrer }); };
        if (has_v8) { let _: LedgerV2 = df::remove(uid, LedgerV2Key { referrer }); };
        if (df::exists(uid, RevKey { referrer })) *df::borrow_mut(uid, RevKey { referrer }) = merged
        else df::add(uid, RevKey { referrer }, merged);
    };
    df::borrow_mut(uid, RevKey { referrer })
}

fun add_old(
    l: &mut RevLedger,
    players: u64,
    bets: u64,
    wagered: u64,
    won: u64,
    plus: u128,
    minus: u128,
    margin: u128,
    claimed: u64,
) {
    l.players = l.players + players;
    l.bets = l.bets + bets;
    l.wagered = l.wagered + wagered;
    l.won_by_players = l.won_by_players + won;
    l.plus = l.plus + plus;
    l.minus = l.minus + minus;
    l.limit = l.limit + margin * LEGACY_LIMIT_BPS;
    l.claimed = l.claimed + claimed;
}

#[test_only]
/// A player bound before v9 (no mode), with a v7 and a v8 ledger of one lost
/// bet of `wagered` each (2% edge).
public fun add_legacy_for_testing(uid: &mut UID, player: address, referrer: address, wagered: u64, claimed: u64) {
    df::add(uid, RefKey { player }, referrer);
    let plus = (wagered as u128) * 3000;
    df::add(uid, LedgerKey { referrer }, Ledger {
        players: 1, bets: 1, wagered, won_by_players: 0, plus, minus: 0, claimed,
    });
    df::add(uid, LedgerV2Key { referrer }, LedgerV2 {
        players: 1, bets: 1, wagered, won_by_players: 0, plus, minus: 0,
        margin: (wagered as u128) * LEGACY_EDGE_BPS, claimed: 0,
    });
}
