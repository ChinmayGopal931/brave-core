// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

mod exit;
mod payment;
mod sync;

use ark_bn254::Fr;
use serde::Serialize;

use crate::{
    abi::{Address, Words},
    keys::Keys,
    note::Note,
    pool::Pool,
    prove::{Circuit, Prover},
    Amount, Bps, Config, Error,
};

use sync::Round;

pub use payment::Payment;

/// Holds the key and what the last sync found out.
pub struct Wallet {
    config: Config,
    keys: Keys,
    withdrawal_prover: Option<Prover>,
    commitment_prover: Option<Prover>,
    /// The sync that waits for answers.
    round: Option<Round>,
    /// Not there until a sync was complete.
    pool: Option<Pool>,
    notes: Vec<Note>,
    next_deposit: u64,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Balance {
    pub chain_id: String,
    /// Can be paid out in private.
    pub ready: Amount,
    /// Isn't approved yet, or not known to be if `lists_match_chain` is false.
    pub waiting: Amount,
    pub notes: Vec<BalanceNote>,
    /// The last block that the last complete sync has seen.
    pub block: Option<u64>,
    /// Enough for a public exit, even if the approval list is unavailable.
    pub deposits_match_chain: bool,
    pub lists_match_chain: bool,
    pub minimum_deposit: Option<Amount>,
    pub deposit_fee_bps: Option<Bps>,
}

/// What is left of one deposit.
#[derive(Debug, PartialEq, Serialize)]
pub struct BalanceNote {
    /// The number of the deposit, from 0.
    pub deposit: u64,
    /// Only this public account can take it back, see [`Wallet::exit`].
    pub depositor: Address,
    pub value: Amount,
    pub approved: bool,
    /// The block of the deposit.
    pub block: u64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Deposit {
    /// The public account has to send them in this order.
    pub transactions: [Transaction; 2],
    /// What is left after the fee of the pool.
    pub private: Amount,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Transaction {
    pub to: Address,
    pub data: String,
    pub value: &'static str,
}

impl Transaction {
    /// It sends no ETH.
    fn new(to: Address, call: Words) -> Self {
        Self { to, data: call.hex(), value: "0x0" }
    }
}

impl Wallet {
    /// `key` is [`crate::keys::key_from_seed`] of the recovery phrase.
    pub fn new(key: &[u8; 32], config: Config) -> Result<Self, Error> {
        Ok(Self {
            keys: Keys::new(key, config.chain_id, config.entrypoint)?,
            config,
            withdrawal_prover: None,
            commitment_prover: None,
            round: None,
            pool: None,
            notes: vec![],
            next_deposit: 0,
        })
    }

    /// Needed once per circuit: [`Circuit::Withdrawal`] before
    /// [`Self::withdraw`] and [`Circuit::Commitment`] before [`Self::exit`].
    pub fn load_prover(&mut self, circuit: Circuit, prover: Prover) {
        match circuit {
            Circuit::Withdrawal => self.withdrawal_prover = Some(prover),
            Circuit::Commitment => self.commitment_prover = Some(prover),
        }
    }

    pub fn balance(&self) -> Balance {
        let notes: Vec<_> = self
            .notes
            .iter()
            .map(|note| BalanceNote {
                deposit: note.deposit,
                depositor: note.depositor,
                value: note.value,
                approved: self.is_approved(note.label),
                block: note.block,
            })
            .collect();
        let sum = |approved: bool| {
            Amount(notes.iter().filter(|n| n.approved == approved).map(|n| n.value.0).sum())
        };
        Balance {
            chain_id: self.config.hex_chain_id(),
            ready: sum(true),
            waiting: sum(false),
            notes,
            block: self.pool.as_ref().map(|pool| pool.head),
            deposits_match_chain: self.pool.as_ref().is_some_and(Pool::deposits_match),
            lists_match_chain: self.pool.as_ref().is_some_and(Pool::lists_match),
            minimum_deposit: self.pool.as_ref().map(|pool| pool.terms.minimum_deposit),
            deposit_fee_bps: self.pool.as_ref().map(|pool| pool.terms.deposit_fee),
        }
    }

    /// The transactions that move `amount` into the pool. Sync again before the
    /// next deposit. Without that it gets the same secrets as this one and the
    /// contract refuses it.
    pub fn deposit(&self, amount: Amount) -> Result<Deposit, Error> {
        let terms = &self.pool()?.terms;
        if amount < terms.minimum_deposit {
            return Err(Error::DepositTooSmall(terms.minimum_deposit.0));
        }
        let Config { entrypoint, token, .. } = self.config;
        let approve = Words::call("approve(address,uint256)").address(entrypoint).uint(amount);
        let deposit = Words::call("deposit(address,uint256,uint256)")
            .address(token)
            .uint(amount)
            .uint(self.keys.note(self.next_deposit, 0).precommitment);
        Ok(Deposit {
            transactions: [Transaction::new(token, approve), Transaction::new(entrypoint, deposit)],
            private: Amount(amount.0 - terms.deposit_fee.of(amount).0),
        })
    }

    fn pool(&self) -> Result<&Pool, Error> {
        self.pool.as_ref().ok_or(Error::NotSynced)
    }

    fn is_approved(&self, label: Fr) -> bool {
        self.pool.as_ref().is_some_and(|pool| pool.approved.leaves().contains(&label))
    }
}
