// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! Finds the notes of a wallet, the parts of its private balance, in the events
//! of the pool.

use std::collections::{HashMap, HashSet};

use ark_bn254::Fr;
use ruint::aliases::U256;
use serde::Deserialize;

use crate::{
    abi::{parse_words, to_field, topic, Address},
    keys::Keys,
    request::Quantity,
    Amount, Error,
};

/// What is left of one deposit.
pub(crate) struct Note {
    /// The number of the deposit, from 0.
    pub deposit: u64,
    /// How many payments took something from it.
    pub spends: u64,
    /// The pool gives every deposit a label and approves labels.
    pub label: Fr,
    pub value: Amount,
    pub commitment: Fr,
    /// The block of the deposit.
    pub block: u64,
    /// The public account that made the deposit.
    pub depositor: Address,
}

/// An event as the node returns it.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Log {
    address: Address,
    topics: Vec<String>,
    data: String,
    block_number: Quantity,
}

impl Log {
    /// The first value that is a topic.
    fn account(&self) -> Result<Address, Error> {
        self.topics
            .get(1)
            .and_then(|topic| parse_words(topic)?.first().copied())
            .and_then(|word| word.try_into().ok())
            .ok_or(Error::InvalidNodeAnswer("event"))
    }

    /// The first values that aren't topics.
    fn words<const N: usize>(&self) -> Result<[U256; N], Error> {
        parse_words(&self.data)
            .and_then(|words| words.first_chunk().copied())
            .ok_or(Error::InvalidNodeAnswer("event"))
    }
}

pub(crate) struct Event {
    pub block: u64,
    pub kind: EventKind,
}

pub(crate) enum EventKind {
    /// A new leaf in the tree of all deposits.
    Leaf {
        index: usize,
        leaf: Fr,
    },
    Deposit {
        commitment: Fr,
        label: Fr,
        value: Amount,
        precommitment: Fr,
        depositor: Address,
    },
    /// A deposit in another pool. Only its number matters here.
    OtherDeposit {
        precommitment: Fr,
    },
    Withdrawal {
        value: Amount,
        nullifier_hash: Fr,
        /// Of the note that is left.
        commitment: Fr,
    },
    /// The depositor took everything back in public.
    Exit {
        label: Fr,
    },
}

impl Event {
    /// Returns `None` for an event that doesn't matter here.
    pub fn parse(log: &Log, pool: Address) -> Result<Option<Self>, Error> {
        let Some(name) = log.topics.first() else { return Ok(None) };
        let is = |signature: &str| *name == topic(signature);
        let is_deposit = is("Deposited(address,uint256,uint256,uint256,uint256)");

        let kind = if log.address != pool {
            if !is_deposit {
                return Ok(None);
            }
            let [_commitment, _label, _value, precommitment] = log.words()?;
            EventKind::OtherDeposit { precommitment: to_field(precommitment) }
        } else if is("LeafInserted(uint256,uint256,uint256)") {
            let [number, leaf] = log.words()?;
            // The contract counts from 1.
            let index = number.checked_sub(U256::ONE).and_then(|index| index.try_into().ok());
            EventKind::Leaf {
                index: index.ok_or(Error::InvalidNodeAnswer("event"))?,
                leaf: to_field(leaf),
            }
        } else if is_deposit {
            let [commitment, label, value, precommitment] = log.words()?;
            EventKind::Deposit {
                commitment: to_field(commitment),
                label: to_field(label),
                value: value.try_into()?,
                precommitment: to_field(precommitment),
                depositor: log.account()?,
            }
        } else if is("Withdrawn(address,uint256,uint256,uint256)") {
            let [value, nullifier_hash, commitment] = log.words()?;
            EventKind::Withdrawal {
                value: value.try_into()?,
                nullifier_hash: to_field(nullifier_hash),
                commitment: to_field(commitment),
            }
        } else if is("Ragequit(address,uint256,uint256,uint256)") {
            let [_commitment, label] = log.words()?;
            EventKind::Exit { label: to_field(label) }
        } else {
            return Ok(None);
        };
        Ok(Some(Self { block: log.block_number.0, kind }))
    }
}

/// `events` are all events of the pools since the first deposit of `keys`. Also
/// returns the number of the next deposit.
pub(crate) fn find_notes(keys: &Keys, events: &[Event]) -> (Vec<Note>, u64) {
    let mut deposits = HashMap::new();
    let mut withdrawals = HashMap::new();
    let mut exits = HashSet::new();
    for event in events {
        match event.kind {
            EventKind::Leaf { .. } => {}
            EventKind::Deposit { commitment, label, value, precommitment, depositor } => {
                let note = Note {
                    deposit: 0,
                    spends: 0,
                    label,
                    value,
                    commitment,
                    block: event.block,
                    depositor,
                };
                deposits.insert(precommitment, Some(note));
            }
            EventKind::OtherDeposit { precommitment } => {
                deposits.insert(precommitment, None);
            }
            EventKind::Withdrawal { value, nullifier_hash, commitment } => {
                withdrawals.insert(nullifier_hash, (value, commitment));
            }
            EventKind::Exit { label } => {
                exits.insert(label);
            }
        }
    }

    let mut notes = vec![];
    let mut next = 0;
    for deposit in 0.. {
        let mut secrets = keys.note(deposit, 0);
        let Some(note) = deposits.remove(&secrets.precommitment) else { break };
        next = deposit + 1;
        let Some(mut note) = note else { continue };
        note.deposit = deposit;
        while let Some((value, commitment)) = withdrawals.get(&secrets.nullifier_hash) {
            note.value.0 = note.value.0.saturating_sub(value.0);
            note.commitment = *commitment;
            note.spends += 1;
            secrets = keys.note(deposit, note.spends);
        }
        if exits.contains(&note.label) {
            note.value = Amount(0);
        }
        notes.push(note);
    }
    (notes, next)
}
