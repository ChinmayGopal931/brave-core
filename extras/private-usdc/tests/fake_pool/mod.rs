// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! A pool with its node and its server, for one wallet and some strangers.

use ark_bn254::Fr;
use serde_json::{json, Value};
use shield::{
    abi::{topic, Address, Words},
    hash::poseidon,
    keys::Keys,
    tree::Tree,
    Config, Error, Request, Wallet,
};

const KEY: [u8; 32] = [7; 32];

/// The public account that makes all deposits.
pub const DEPOSITOR: Address = Address([0xdd; 20]);

/// The first block with an event in the USDC pool.
pub const FIRST_BLOCK: u64 = 22_153_713;

pub const MINIMUM_DEPOSIT: u64 = 25_000_000;
pub const DEPOSIT_FEE_BPS: u64 = 50;
pub const MAX_RELAY_FEE_BPS: u64 = 100;

pub struct FakePool {
    /// The last block. New events are in this one.
    pub head: u64,
    pub leaves: Vec<Fr>,
    pub approved: Vec<Fr>,
    pub approval_server_online: bool,
    pub keys: Keys,
    events: Vec<(u64, Value)>,
}

impl FakePool {
    pub fn new() -> Self {
        let config = Config::default();
        Self {
            head: FIRST_BLOCK,
            leaves: vec![],
            approved: vec![],
            approval_server_online: true,
            keys: Keys::new(&KEY, config.chain_id, config.entrypoint).unwrap(),
            events: vec![],
        }
    }

    pub fn wallet() -> Wallet {
        Self::wallet_with_config(Config::default())
    }

    pub fn wallet_with_config(config: Config) -> Wallet {
        Wallet::new(&KEY, config).unwrap()
    }

    /// Adds deposit number `deposit` of the wallet and returns its label.
    pub fn deposit(&mut self, deposit: u64, value: u64) -> Fr {
        self.add_deposit(self.keys.note(deposit, 0).precommitment, value)
    }

    pub fn deposit_of_stranger(&mut self, value: u64) -> Fr {
        self.add_deposit(Fr::from(self.leaves.len() as u64), value)
    }

    /// Adds deposit number `deposit` of the wallet to the pool of another token,
    /// whose amounts can be too large for this one.
    pub fn deposit_elsewhere(&mut self, deposit: u64) {
        let precommitment = self.keys.note(deposit, 0).precommitment;
        self.add_event_of(
            Config::default().other_pools[0],
            "Deposited(address,uint256,uint256,uint256,uint256)",
            &[Fr::from(1), Fr::from(1), -Fr::from(1), precommitment],
        );
    }

    fn add_deposit(&mut self, precommitment: Fr, value: u64) -> Fr {
        let label = Fr::from(1_000 + self.leaves.len() as u64);
        let commitment = poseidon(&[value.into(), label, precommitment]);
        self.add_event(
            "Deposited(address,uint256,uint256,uint256,uint256)",
            &[commitment, label, value.into(), precommitment],
        );
        self.add_leaf(commitment);
        label
    }

    /// The wallet takes something out of the note that is left of its deposit
    /// after `spends` withdrawals. Returns the commitment of the new note with
    /// the value `left`.
    pub fn withdraw(&mut self, deposit: u64, spends: u64, label: Fr, value: u64, left: u64) -> Fr {
        let next = self.keys.note(deposit, spends + 1);
        let commitment = poseidon(&[left.into(), label, next.precommitment]);
        let nullifier_hash = self.keys.note(deposit, spends).nullifier_hash;
        self.add_event(
            "Withdrawn(address,uint256,uint256,uint256)",
            &[value.into(), nullifier_hash, commitment],
        );
        self.add_leaf(commitment);
        commitment
    }

    /// The depositor takes everything back in public.
    pub fn exit(&mut self, label: Fr) {
        self.add_event(
            "Ragequit(address,uint256,uint256,uint256)",
            &[Fr::from(1), label, Fr::from(1)],
        );
    }

    /// The chain drops all blocks after `head`.
    pub fn drop_blocks_after(&mut self, head: u64) {
        self.head = head;
        self.events.retain(|(block, _)| *block <= head);
    }

    fn add_leaf(&mut self, leaf: Fr) {
        self.leaves.push(leaf);
        let index = Fr::from(self.leaves.len() as u64);
        self.add_event(
            "LeafInserted(uint256,uint256,uint256)",
            &[index, leaf, Tree::new(self.leaves.clone()).root()],
        );
    }

    fn add_event(&mut self, signature: &str, data: &[Fr]) {
        self.add_event_of(Config::default().pool, signature, data);
    }

    fn add_event_of(&mut self, pool: Address, signature: &str, data: &[Fr]) {
        let data = data.iter().fold(Words::default(), |words, value| words.uint(*value));
        let event = json!({
            "address": pool,
            "topics": [topic(signature), Words::default().address(DEPOSITOR).hex()],
            "data": data.hex(),
            "blockNumber": format!("{:#x}", self.head),
        });
        self.events.push((self.head, event));
    }

    /// The answer of the server, or of the node to a JSON-RPC request.
    pub fn answer(&self, request: &Request) -> Value {
        let Some(body) = &request.body else {
            if !self.approval_server_online {
                return Value::Null;
            }
            let text = |list: &[Fr]| list.iter().map(ToString::to_string).collect::<Vec<_>>();
            return json!({
                "aspLeaves": text(&self.approved),
                "stateTreeLeaves": text(&self.leaves),
            });
        };
        let body: Value = serde_json::from_str(body).unwrap();
        let params = &body["params"][0];
        let result = match body["method"].as_str().unwrap() {
            "eth_blockNumber" => json!(format!("{:#x}", self.head)),
            "eth_call" => json!(self.call(params["data"].as_str().unwrap()).hex()),
            "eth_getLogs" => {
                let (from, to) = (number(&params["fromBlock"]), number(&params["toBlock"]));
                let pools = params["address"].as_array().unwrap();
                let found = self.events.iter().filter(|(block, event)| {
                    (from..=to).contains(block) && pools.contains(&event["address"])
                });
                found.map(|(_, event)| event.clone()).collect()
            }
            method => panic!("unexpected call of {method}"),
        };
        json!({ "jsonrpc": "2.0", "id": 1, "result": result })
    }

    fn call(&self, data: &str) -> Words {
        let is = |signature: &str| data.starts_with(&Words::call(signature).hex());
        let words = Words::default();
        if is("currentRoot()") {
            words.uint(Tree::new(self.leaves.clone()).root())
        } else if is("currentTreeSize()") {
            words.uint(Fr::from(self.leaves.len() as u64))
        } else if is("latestRoot()") {
            words.uint(Tree::new(self.approved.clone()).root())
        } else if is("assetConfig(address)") {
            words
                .address(Config::default().pool)
                .uint(Fr::from(MINIMUM_DEPOSIT))
                .uint(Fr::from(DEPOSIT_FEE_BPS))
                .uint(Fr::from(MAX_RELAY_FEE_BPS))
        } else {
            panic!("unexpected call {data}")
        }
    }

    pub fn sync(&self, wallet: &mut Wallet) -> Result<(), Error> {
        self.sync_with(wallet, |_, _| {})
    }

    /// `change` can change the answers of round 0 and of round 1.
    pub fn sync_with(
        &self,
        wallet: &mut Wallet,
        change: impl Fn(usize, &mut Vec<Value>),
    ) -> Result<(), Error> {
        let mut requests = wallet.start_sync();
        for round in 0.. {
            if requests.is_empty() {
                break;
            }
            let mut answers = requests.iter().map(|request| self.answer(request)).collect();
            change(round, &mut answers);
            requests = wallet.continue_sync(&json!(answers).to_string())?;
        }
        Ok(())
    }
}

pub fn number(value: &Value) -> u64 {
    u64::from_str_radix(value.as_str().unwrap().strip_prefix("0x").unwrap(), 16).unwrap()
}
