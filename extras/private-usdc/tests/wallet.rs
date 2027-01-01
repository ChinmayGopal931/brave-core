// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

mod fake_pool;

use std::{env, fs, path::Path};

use ark_bn254::Fr;
use fake_pool::{number, FakePool, DEPOSITOR, FIRST_BLOCK, MAX_RELAY_FEE_BPS, MINIMUM_DEPOSIT};
use ruint::aliases::U256;
use serde_json::{json, Value};
use shield::{
    abi::{Address, Words},
    Amount, Circuit, Config, Error, Prover, Wallet,
};

const RECEIVER: &str = "0x1111111111111111111111111111111111111111";
const OTHER: &str = "0x2222222222222222222222222222222222222222";

fn address(text: &str) -> Address {
    text.parse().unwrap()
}

/// The parts of the balance as (value, approved).
fn notes(wallet: &Wallet) -> Vec<(u128, bool)> {
    wallet.balance().notes.iter().map(|note| (note.value.0, note.approved)).collect()
}

#[test]
fn nothing_is_known_before_a_sync() {
    let wallet = FakePool::wallet();
    assert_eq!(
        json!(wallet.balance()),
        json!({
            "chainId": "0x1",
            "ready": "0",
            "waiting": "0",
            "notes": [],
            "block": null,
            "depositsMatchChain": false,
            "listsMatchChain": false,
            "minimumDeposit": null,
            "depositFeeBps": null,
        })
    );
    assert!(matches!(wallet.deposit(Amount(100)), Err(Error::NotSynced)));
    assert!(matches!(wallet.withdraw(address(RECEIVER), Amount(100), None), Err(Error::NotSynced)));
    assert!(matches!(wallet.exit(0), Err(Error::NotSynced)));
}

#[test]
fn sepolia_has_its_own_pool_and_node() {
    let config = Config::from_json(r#"{ "chainId": 11155111 }"#).unwrap();
    let mut wallet = FakePool::wallet_with_config(config);
    assert_eq!(json!(wallet.balance())["chainId"], "0xaa36a7");

    let requests = json!(wallet.start_sync());
    // Nobody has to ask how large the tree was before its first block.
    assert_eq!(requests.as_array().unwrap().len(), 2);
    assert_eq!(requests[0]["url"], "https://dw.0xbow.io/11155111/public/mt-leaves");
    assert_eq!(requests[0].get("chainId"), None);
    assert_eq!(requests[1]["url"], "node");
    assert_eq!(requests[1]["chainId"], "0xaa36a7");
}

#[test]
fn deposits_wait_for_approval() {
    let mut pool = FakePool::new();
    let label = pool.deposit(0, 100_000_000);
    pool.deposit_of_stranger(30_000_000);
    pool.head += 1;
    pool.deposit(1, 50_000_000);
    pool.approved.push(label);

    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();
    assert_eq!(
        json!(wallet.balance()),
        json!({
            "chainId": "0x1",
            "ready": "100000000",
            "waiting": "50000000",
            "notes": [
                {
                    "deposit": 0,
                    "depositor": DEPOSITOR,
                    "value": "100000000",
                    "approved": true,
                    "block": FIRST_BLOCK,
                },
                {
                    "deposit": 1,
                    "depositor": DEPOSITOR,
                    "value": "50000000",
                    "approved": false,
                    "block": FIRST_BLOCK + 1,
                },
            ],
            "block": FIRST_BLOCK + 1,
            "depositsMatchChain": true,
            "listsMatchChain": true,
            "minimumDeposit": "25000000",
            "depositFeeBps": 50,
        })
    );
}

#[test]
fn withdrawals_and_exits_lower_the_balance() {
    let mut pool = FakePool::new();
    let first = pool.deposit(0, 100);
    let second = pool.deposit(1, 50);
    pool.approved = vec![first, second];
    let mut wallet = FakePool::wallet();

    pool.withdraw(0, 0, first, 40, 60);
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet), [(60, true), (50, true)]);

    pool.withdraw(0, 1, first, 60, 0);
    pool.exit(second);
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet), [(0, true), (0, true)]);
}

#[test]
fn deposits_in_other_pools_use_up_numbers() {
    let mut pool = FakePool::new();
    pool.deposit_elsewhere(0);
    pool.approved = vec![pool.deposit(1, 500_000_000)];
    pool.deposit_elsewhere(2);

    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet), [(500_000_000, true)]);
    assert_eq!(wallet.balance().notes[0].deposit, 1);

    let deposit = wallet.deposit(Amount(MINIMUM_DEPOSIT.into())).unwrap();
    let precommitment = Words::default().uint(pool.keys.note(3, 0).precommitment).hex();
    assert!(deposit.transactions[1].data.ends_with(&precommitment[2..]));
}

#[test]
fn finds_the_events_of_every_block() {
    let mut pool = FakePool::new();
    // One request for logs covers 2000 blocks.
    for (deposit, block) in [0, 1999, 2000, 4500].into_iter().enumerate() {
        pool.head = FIRST_BLOCK + block;
        pool.deposit(deposit as u64, 100);
    }
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet).len(), 4);
}

#[test]
fn next_sync_only_reads_the_last_blocks() {
    let mut pool = FakePool::new();
    pool.head += 10_000;
    pool.deposit(0, 100);
    pool.head += 100;
    pool.deposit(1, 100);
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet).len(), 2);

    // The chain drops the block with the second deposit.
    let head = pool.head;
    pool.drop_blocks_after(head - 1);
    pool.leaves.pop();
    pool.head = head + 1;

    let requests = wallet.start_sync();
    let answers: Vec<_> = requests.iter().map(|request| pool.answer(request)).collect();
    let requests = wallet.continue_sync(&json!(answers).to_string()).unwrap();
    let logs: Value =
        serde_json::from_str(requests.last().unwrap().body.as_ref().unwrap()).unwrap();
    assert_eq!(requests.len(), 5);
    assert_eq!(number(&logs["params"][0]["fromBlock"]), head - 64);
    assert_eq!(number(&logs["params"][0]["toBlock"]), head + 1);

    let answers: Vec<_> = requests.iter().map(|request| pool.answer(request)).collect();
    assert!(wallet.continue_sync(&json!(answers).to_string()).unwrap().is_empty());
    assert_eq!(notes(&wallet).len(), 1);
}

#[test]
fn lists_only_count_with_the_root_of_the_chain() {
    let mut pool = FakePool::new();
    let label = pool.deposit(0, 100);
    pool.approved = vec![label];
    let label = label.to_string();

    for lists in [
        Value::Null,
        json!("an error"),
        json!({}),
        json!({ "aspLeaves": [1], "stateTreeLeaves": [] }),
        json!({ "aspLeaves": ["one"], "stateTreeLeaves": [] }),
        json!({ "aspLeaves": [label, "1"], "stateTreeLeaves": [] }),
    ] {
        let mut wallet = FakePool::wallet();
        pool.sync_with(&mut wallet, |round, answers| {
            if round == 0 {
                answers[0] = lists.clone();
            }
        })
        .unwrap();
        assert_eq!(notes(&wallet), [(100, false)], "{lists}");
        assert!(!wallet.balance().lists_match_chain, "{lists}");
    }
}

#[test]
fn a_fresh_wallet_can_recover_a_deposit_without_the_approval_server() {
    let mut pool = FakePool::new();
    let label = pool.deposit(0, 100);
    pool.approved = vec![label];
    pool.withdraw(0, 0, label, 40, 60);
    let mut wallet = FakePool::wallet();
    pool.approval_server_online = false;
    pool.sync(&mut wallet).unwrap();

    let balance = wallet.balance();
    assert!(balance.deposits_match_chain);
    assert!(!balance.lists_match_chain);
    assert_eq!(notes(&wallet), [(60, false)]);
    assert!(matches!(wallet.exit(0), Err(Error::ProverNotLoaded)));
    assert!(matches!(
        wallet.withdraw(address(RECEIVER), Amount(60), None),
        Err(Error::ListsDontMatch)
    ));

    pool.approval_server_online = true;
    pool.sync(&mut wallet).unwrap();
    assert!(wallet.balance().lists_match_chain);
    assert_eq!(notes(&wallet), [(60, true)]);
}

#[test]
fn recovery_follows_a_replaced_deposit_while_the_approval_server_is_down() {
    let mut pool = FakePool::new();
    pool.approval_server_online = false;
    pool.head += 1;
    pool.deposit(0, 100);
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();
    assert!(wallet.balance().deposits_match_chain);

    // A reorganization replaces the last leaf without changing the tree size.
    pool.drop_blocks_after(FIRST_BLOCK);
    pool.leaves.pop();
    pool.head += 1;
    pool.deposit(0, 50);
    pool.sync(&mut wallet).unwrap();
    assert!(wallet.balance().deposits_match_chain);
    assert!(!wallet.balance().lists_match_chain);
    assert_eq!(notes(&wallet), [(50, false)]);
}

#[test]
fn an_exit_rechecks_the_deposit_tree_after_a_refresh() {
    let mut pool = FakePool::new();
    pool.deposit(0, 100);
    let mut wallet = FakePool::wallet();
    pool.approval_server_online = false;
    pool.sync(&mut wallet).unwrap();
    assert!(wallet.balance().deposits_match_chain);

    // The node now reports a different root for the same events.
    pool.sync_with(&mut wallet, |round, answers| {
        if round == 1 {
            answers[0]["result"] = json!(Words::default().uint(Fr::from(1)).hex());
        }
    })
    .unwrap();
    assert!(!wallet.balance().deposits_match_chain);
    assert!(matches!(wallet.exit(0), Err(Error::ListsDontMatch)));
}

#[test]
fn known_lists_count_while_the_server_is_down() {
    let mut pool = FakePool::new();
    pool.approved = vec![pool.deposit(0, 100)];
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();

    pool.deposit(1, 50);
    pool.approval_server_online = false;
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet), [(100, true), (50, false)]);
    assert!(wallet.balance().lists_match_chain);

    // The chain has a newer list.
    pool.approved.push(Fr::from(1));
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet), [(100, false), (50, false)]);
}

#[test]
fn list_of_deposits_can_be_older_or_newer_than_the_node() {
    let mut pool = FakePool::new();
    pool.approved = vec![pool.deposit(0, 100)];
    pool.deposit(1, 50);
    for leaves in [json!([pool.leaves[0].to_string()]), {
        let mut leaves: Vec<_> = pool.leaves.iter().map(ToString::to_string).collect();
        leaves.push("1".into());
        json!(leaves)
    }] {
        let mut wallet = FakePool::wallet();
        pool.sync_with(&mut wallet, |round, answers| {
            if round == 0 {
                answers[0]["stateTreeLeaves"] = leaves.clone();
            }
        })
        .unwrap();
        assert!(wallet.balance().lists_match_chain, "{leaves}");
    }
}

#[test]
fn failed_sync_changes_nothing() {
    let mut pool = FakePool::new();
    pool.approved = vec![pool.deposit(0, 100)];
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();
    let balance = wallet.balance();

    pool.deposit(1, 50);
    for answer in [
        Value::Null,
        json!({}),
        json!({ "error": { "code": -32000, "message": "too many requests" } }),
        json!({ "result": 5 }),
        json!({ "result": "0x" }),
        json!({ "result": [{}] }),
    ] {
        for (round, position) in [(0, 1), (1, 0), (1, 1), (1, 2), (1, 3), (1, 4)] {
            let result = pool.sync_with(&mut wallet, |current_round, answers| {
                if current_round == round {
                    answers[position] = answer.clone();
                }
            });
            assert!(result.is_err(), "{answer} at {position} in round {round}");
            assert_eq!(wallet.balance(), balance);
        }
    }
    // An event would be missing.
    let result = pool.sync_with(&mut wallet, |round, answers| answers.truncate(2 + 2 * round));
    assert!(matches!(result, Err(Error::MissingAnswer)));
    assert_eq!(wallet.balance(), balance);

    assert!(matches!(wallet.continue_sync("[]"), Err(Error::NoSyncRunning)));
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet).len(), 2);
}

#[test]
fn absurd_block_numbers_are_refused() {
    let mut wallet = FakePool::wallet();
    for head in ["0x1", "0xffffffffffffffff"] {
        assert_eq!(wallet.start_sync().len(), 2);
        let answers = json!([null, { "result": head }]).to_string();
        assert!(matches!(wallet.continue_sync(&answers), Err(Error::InvalidHead(_))));
    }
}

#[test]
fn absurd_fees_are_refused() {
    let pool = FakePool::new();
    let mut wallet = FakePool::wallet();
    let result = pool.sync_with(&mut wallet, |round, answers| {
        if round == 1 {
            let terms = [0, 0, 10_001, 0].map(U256::from);
            let terms = terms.into_iter().fold(Words::default(), |words, term| words.uint(term));
            answers[3] = json!({ "result": terms.hex() });
        }
    });
    assert!(matches!(result, Err(Error::InvalidNodeAnswer(_))));
}

#[test]
fn deposit_has_an_approval_and_a_deposit_call() {
    let mut pool = FakePool::new();
    pool.deposit(0, 100);
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();

    let precommitment: U256 = pool.keys.note(1, 0).precommitment.into();
    assert_eq!(
        json!(wallet.deposit(Amount(100_000_000)).unwrap()),
        json!({
            "transactions": [
                {
                    "to": "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
                    "data": concat!(
                        "0x095ea7b3",
                        "0000000000000000000000006818809eefce719e480a7526d76bd3e561526b46",
                        "0000000000000000000000000000000000000000000000000000000005f5e100",
                    ),
                    "value": "0x0",
                },
                {
                    "to": "0x6818809eefce719e480a7526d76bd3e561526b46",
                    "data": format!(
                        "{}{precommitment:064x}",
                        concat!(
                            "0x0efe6a8b",
                            "000000000000000000000000a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
                            "0000000000000000000000000000000000000000000000000000000005f5e100",
                        )
                    ),
                    "value": "0x0",
                },
            ],
            "private": "99500000",
        })
    );

    let minimum = u128::from(MINIMUM_DEPOSIT);
    assert!(wallet.deposit(Amount(minimum)).is_ok());
    assert!(matches!(
        wallet.deposit(Amount(minimum - 1)),
        Err(Error::DepositTooSmall(m)) if m == minimum
    ));
}

#[test]
fn quote_request_has_receiver_and_amount() {
    let request = FakePool::wallet().quote(address(RECEIVER), Amount(40_000_000));
    assert_eq!(request.method, "POST");
    assert_eq!(request.url, "https://fastrelay.xyz/relayer/quote");
    let body: Value = serde_json::from_str(&request.body.unwrap()).unwrap();
    assert_eq!(
        body,
        json!({
            "chainId": "0x1",
            "amount": "40000000",
            "asset": "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",
            "recipient": RECEIVER,
            "extraGas": false,
        })
    );
}

fn quote(receiver: &str, fee_bps: u64) -> String {
    quote_with(Words::default().address(address(receiver)), fee_bps)
}

fn quote_with(receiver: Words, fee_bps: u64) -> String {
    let data = receiver.address(address(OTHER)).uint(U256::from(fee_bps)).hex();
    json!({ "feeCommitment": { "withdrawalData": data } }).to_string()
}

#[test]
fn payments_that_cannot_work_are_refused() {
    let mut pool = FakePool::new();
    pool.approved = vec![pool.deposit(0, 100), pool.deposit(1, 50)];
    pool.deposit(2, 1_000);
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();

    let to = address(RECEIVER);
    let withdraw =
        |amount, quote: &str| wallet.withdraw(to, Amount(amount), Some(quote)).unwrap_err();
    let good_quote = quote(RECEIVER, MAX_RELAY_FEE_BPS);
    assert!(matches!(withdraw(0, &good_quote), Error::InvalidAmount));
    assert!(matches!(withdraw(101, &good_quote), Error::PaymentTooLarge(100)));
    assert!(matches!(withdraw(100, &quote(OTHER, 1)), Error::QuoteForOtherReceiver));
    let no_address = quote_with(Words::default().hash([1; 32]), 1);
    assert!(matches!(withdraw(100, &no_address), Error::InvalidAddress));
    for fee_bps in [MAX_RELAY_FEE_BPS + 1, 10_001] {
        assert!(matches!(withdraw(100, &quote(RECEIVER, fee_bps)), Error::FeeTooHigh));
    }
    for no_quote in [
        "null",
        r#"{ "error": "unsupported" }"#,
        r#"{ "feeCommitment": null }"#,
        r#"{ "feeCommitment": { "withdrawalData": "0x" } }"#,
    ] {
        assert!(matches!(withdraw(100, no_quote), Error::NoQuote(_)), "{no_quote}");
    }
    // Only the proof is missing.
    assert!(matches!(withdraw(100, &good_quote), Error::ProverNotLoaded));

    pool.approved.push(Fr::from(1));
    pool.sync_with(&mut wallet, |round, answers| {
        if round == 0 {
            answers[0] = Value::Null;
        }
    })
    .unwrap();
    assert!(matches!(
        wallet.withdraw(to, Amount(100), Some(&good_quote)),
        Err(Error::ListsDontMatch)
    ));
}

#[test]
fn other_proving_files_are_refused() {
    for circuit in [Circuit::Withdrawal, Circuit::Commitment] {
        let prover = Prover::new(circuit, b"not a key", b"");
        assert!(matches!(prover, Err(Error::WrongProvingFile(_))));
    }
}

#[test]
fn only_what_is_left_can_be_taken_back() {
    let mut pool = FakePool::new();
    let first = pool.deposit(0, 100);
    pool.deposit(1, 50);
    pool.approved = vec![first];
    pool.exit(first);
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();

    for deposit in [0, 2] {
        assert!(matches!(wallet.exit(deposit), Err(Error::NothingToTakeBack)));
    }
    // Only the proof is missing.
    assert!(matches!(wallet.exit(1), Err(Error::ProverNotLoaded)));
}

/// Reads the files of `circuit`, which come from build.py.
fn prover(circuit: Circuit, name: &str) -> Prover {
    let dir = env::var("SHIELD_LIBRARY_DIR").expect("the folder of build.py");
    let read = |ending| fs::read(Path::new(&dir).join(format!("{name}.{ending}"))).unwrap();
    Prover::new(circuit, &read("zkey"), &read("wasm")).unwrap()
}

/// Ties a proof to its receiver and its fee, here to those of
/// `quote(RECEIVER, 10)`: keccak256(abi.encode(withdrawal, scope)) in the field
/// of the proofs, computed with Foundry.
const CONTEXT: &str =
    "6241916911699641525556712795879145847452594625065241059198112654520502274909";

/// Pays `amount` and returns the public signals of the proof. The wallet itself
/// checks that the proof is valid.
fn pay(wallet: &Wallet, amount: u128) -> Vec<String> {
    let quote = quote(RECEIVER, 10);
    let payment = wallet.withdraw(address(RECEIVER), Amount(amount), Some(&quote)).unwrap();
    assert_eq!(payment.fee, Amount(amount / 1_000));
    assert_eq!(payment.receives, Amount(amount - amount / 1_000));

    assert_eq!(payment.request.url, "https://fastrelay.xyz/relayer/request");
    let body: Value = serde_json::from_str(&payment.request.body.unwrap()).unwrap();
    let quote: Value = serde_json::from_str(&quote).unwrap();
    assert_eq!(body["feeCommitment"], quote["feeCommitment"]);
    assert_eq!(body["withdrawal"]["data"], quote["feeCommitment"]["withdrawalData"]);
    let signals: Vec<String> = serde_json::from_value(body["publicSignals"].clone()).unwrap();
    assert_eq!(signals[7], CONTEXT);

    // The transaction has the same proof and the same signals, after one word.
    // The contract has the halves of the coordinates of `b` the other way
    // round.
    let proof = &body["proof"];
    let (a, b, c) = (&proof["pi_a"], &proof["pi_b"], &proof["pi_c"]);
    let words = [&a[0], &a[1], &b[0][1], &b[0][0], &b[1][1], &b[1][0], &c[0], &c[1]]
        .into_iter()
        .chain(body["publicSignals"].as_array().unwrap())
        .map(|number| number.as_str().unwrap().parse::<U256>().unwrap())
        .fold(Words::default(), |words, number| words.uint(number));
    let start = "0x".len() + 2 * (4 + 32);
    assert_eq!(payment.transaction.data[start..][..16 * 64], words.hex()[2..]);
    signals
}

/// The files come from build.py:
///   SHIELD_LIBRARY_DIR=~/shield cargo test --release -- --ignored
#[test]
#[ignore = "needs the proving files"]
fn payments_have_valid_proofs() {
    let mut pool = FakePool::new();
    pool.deposit_of_stranger(1_000_000);
    let label = pool.deposit(0, 100_000_000);
    let larger = pool.deposit(1, 500_000_000);
    pool.approved = vec![Fr::from(1), larger, label];
    let mut wallet = FakePool::wallet();
    wallet.load_prover(Circuit::Withdrawal, prover(Circuit::Withdrawal, "withdraw"));
    pool.sync(&mut wallet).unwrap();

    let signals = pay(&wallet, 40_000_000);
    let nullifier_hash = pool.keys.note(0, 0).nullifier_hash.to_string();
    let left = pool.withdraw(0, 0, label, 40_000_000, 60_000_000).to_string();
    assert_eq!(signals[..3], [left, nullifier_hash, "40000000".into()]);

    // What is left can be paid too.
    pool.sync(&mut wallet).unwrap();
    let signals = pay(&wallet, 60_000_000);
    let nullifier_hash = pool.keys.note(0, 1).nullifier_hash.to_string();
    let left = pool.withdraw(0, 1, label, 60_000_000, 0).to_string();
    assert_eq!(signals[..3], [left, nullifier_hash, "60000000".into()]);
}

#[test]
#[ignore = "needs the proving files"]
fn exits_have_valid_proofs() {
    let mut pool = FakePool::new();
    let label = pool.deposit(0, 100_000_000);
    pool.deposit(1, 50_000_000);
    pool.approved = vec![label];
    let left = pool.withdraw(0, 0, label, 40_000_000, 60_000_000);
    let mut wallet = FakePool::wallet();
    wallet.load_prover(Circuit::Commitment, prover(Circuit::Commitment, "commitment"));
    pool.approval_server_online = false;
    pool.sync(&mut wallet).unwrap();
    assert!(!wallet.balance().lists_match_chain);

    // One that isn't approved, and what a payment has left of the other one.
    let second = Fr::from(1_001);
    for (deposit, spends, commitment, value, label) in
        [(1, 0, pool.leaves[1], 50_000_000, second), (0, 1, left, 60_000_000, label)]
    {
        let transaction = wallet.exit(deposit).unwrap();
        assert_eq!(transaction.to, Config::default().pool);
        let nullifier_hash = pool.keys.note(deposit, spends).nullifier_hash;
        let signals = [commitment, nullifier_hash, value.into(), label]
            .into_iter()
            .fold(Words::default(), |words, signal| words.uint(signal));
        // After the selector and the eight numbers of the proof.
        let start = "0x".len() + 2 * (4 + 8 * 32);
        assert_eq!(transaction.data[start..], signals.hex()[2..]);
    }
}

#[test]
fn an_incomplete_history_page_is_retried_on_the_next_sync() {
    let mut pool = FakePool::new();
    let first = pool.deposit(0, 100_000_000);
    pool.head += 2_100;
    let second = pool.deposit(1, 50_000_000);
    pool.approved = vec![first, second];
    let mut wallet = FakePool::wallet();

    // The first page of logs comes back empty once. The lists are complete.
    let result = pool.sync_with(&mut wallet, |round, answers| {
        if round == 1 {
            answers[4]["result"] = json!([]);
        }
    });
    assert!(matches!(result, Err(Error::InvalidNodeAnswer("incomplete pool history"))));
    assert_eq!(wallet.balance().block, None);
    // All subsequent requests receive complete responses.
    pool.head += 1;
    pool.sync(&mut wallet).unwrap();
    assert!(wallet.balance().lists_match_chain);
    assert_eq!(notes(&wallet), [(100_000_000, true), (50_000_000, true)]);
}

#[test]
fn an_incomplete_refresh_preserves_the_last_balance_and_cursor() {
    let mut pool = FakePool::new();
    pool.deposit(0, 100);
    let mut wallet = FakePool::wallet();
    pool.sync(&mut wallet).unwrap();
    let before = wallet.balance();
    pool.head += 2_100;
    pool.deposit(1, 50);
    pool.head += 2_100;
    pool.deposit(2, 25);
    for page in [5, 6] {
        let result = pool.sync_with(&mut wallet, |round, answers| {
            if round == 1 {
                answers[page]["result"] = json!([]);
            }
        });
        assert!(result.is_err());
        assert_eq!(wallet.balance(), before);
    }
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet), [(100, false), (50, false), (25, false)]);
}

#[test]
fn a_missing_deposit_event_cannot_be_replaced_by_a_leaf() {
    let mut pool = FakePool::new();
    pool.deposit(0, 100);
    let mut wallet = FakePool::wallet();
    let result = pool.sync_with(&mut wallet, |round, answers| {
        if round == 1 {
            answers[4]["result"].as_array_mut().unwrap().remove(0);
        }
    });
    assert!(result.is_err());
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet), [(100, false)]);
}

#[test]
fn late_scan_starts_after_earlier_deposits() {
    let mut pool = FakePool::new();
    pool.deposit_of_stranger(10);
    pool.head += 100;
    pool.deposit(0, 50);
    let config = Config { start_block: pool.head, ..Config::default() };
    let mut wallet = FakePool::wallet_with_config(config);
    pool.sync_with(&mut wallet, |round, answers| {
        if round == 0 {
            answers[2]["result"] = json!(Words::default().uint(Fr::from(1)).hex());
        }
    })
    .unwrap();
    pool.head += 200;
    pool.deposit(1, 80);
    pool.sync(&mut wallet).unwrap();
    assert_eq!(notes(&wallet), [(50, false), (80, false)]);
}
