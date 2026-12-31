// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! What a sync finds out about the pool.

use ark_bn254::Fr;
use ruint::aliases::U256;
use serde::{Deserialize, Deserializer};

use crate::{
    abi::{parse_words, to_field, Address},
    note::{Event, EventKind, Log},
    request::{node_result, Answer},
    tree::Tree,
    Amount, Bps, Error,
};

/// What the contract asks for.
pub(crate) struct Terms {
    pub minimum_deposit: Amount,
    pub deposit_fee: Bps,
    pub max_relay_fee: Bps,
}

/// The lists of all deposits and of the approved ones, if a server gave them.
#[derive(Default, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub(crate) struct Lists {
    #[serde(deserialize_with = "parse_list")]
    state_tree_leaves: Option<Vec<Fr>>,
    #[serde(deserialize_with = "parse_list")]
    asp_leaves: Option<Vec<Fr>>,
}

impl Lists {
    /// A server can send anything, so lists in another form count as missing.
    pub fn parse(answer: Answer) -> Self {
        answer.and_then(|answer| serde_json::from_str(answer.get()).ok()).unwrap_or_default()
    }
}

/// Reads a list of decimal numbers.
fn parse_list<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<Vec<Fr>>, D::Error> {
    let list = Option::<Vec<String>>::deserialize(deserializer)?;
    list.map(|list| list.iter().map(|number| number.parse()).collect())
        .transpose()
        .map_err(|()| serde::de::Error::custom("not a number"))
}

/// The contracts in one block and the events of the pools up to it.
pub(crate) struct ChainState {
    deposits_root: Fr,
    leaf_count: usize,
    approved_root: Fr,
    terms: Terms,
    events: Vec<Event>,
}

impl ChainState {
    // Lists can have the correct root even if the node silently omitted logs.
    // Check the event stream before replacing either the balance or the cursor.
    pub fn check_history(
        &self,
        previous: Option<&Pool>,
        from: u64,
        first_leaf: usize,
    ) -> Result<(), Error> {
        let retained = previous
            .into_iter()
            .flat_map(|pool| &pool.events)
            .filter(|event| event.block < from && matches!(event.kind, EventKind::Leaf { .. }));
        let start = first_leaf
            .checked_add(retained.count())
            .ok_or(Error::InvalidNodeAnswer("tree size"))?;
        let inserted = self.events.iter().filter_map(|event| match event.kind {
            EventKind::Leaf { index, leaf } => Some((index, leaf)),
            _ => None,
        });
        let commitments = self.events.iter().filter_map(|event| match event.kind {
            EventKind::Deposit { commitment, .. } | EventKind::Withdrawal { commitment, .. } => {
                Some(commitment)
            }
            _ => None,
        });
        if start > self.leaf_count
            || !inserted.clone().map(|(index, _)| index).eq(start..self.leaf_count)
            || !inserted.map(|(_, leaf)| leaf).eq(commitments)
        {
            return Err(Error::InvalidNodeAnswer("incomplete pool history"));
        }
        Ok(())
    }

    /// `answers` are those to `Wallet::chain_requests`.
    pub fn parse(answers: &[Answer], pool: Address) -> Result<Self, Error> {
        let [deposits_root, leaf_count, approved_root, terms, logs @ ..] = answers else {
            return Err(Error::MissingAnswer);
        };
        let [deposits_root] = call_result(*deposits_root)?;
        let [leaf_count] = call_result(*leaf_count)?;
        let [approved_root] = call_result(*approved_root)?;
        let [_pool, minimum_deposit, deposit_fee, max_relay_fee] = call_result(*terms)?;

        let mut events = vec![];
        for logs in logs {
            for log in node_result::<Vec<Log>>(*logs)? {
                events.extend(Event::parse(&log, pool)?);
            }
        }
        Ok(Self {
            deposits_root: to_field(deposits_root),
            leaf_count: leaf_count.try_into().map_err(|_| Error::InvalidNodeAnswer("tree size"))?,
            approved_root: to_field(approved_root),
            terms: Terms {
                minimum_deposit: minimum_deposit.try_into()?,
                deposit_fee: deposit_fee.try_into()?,
                max_relay_fee: max_relay_fee.try_into()?,
            },
            events,
        })
    }
}

/// Reads the first values that a function of a contract returned.
fn call_result<const N: usize>(answer: Answer) -> Result<[U256; N], Error> {
    parse_words(&node_result::<String>(answer)?)
        .and_then(|words| words.first_chunk().copied())
        .ok_or(Error::InvalidNodeAnswer("contract value"))
}

/// The pool in the last block of a sync.
pub(crate) struct Pool {
    pub head: u64,
    /// Number of leaves already present before a custom starting block.
    pub first_leaf: usize,
    pub terms: Terms,
    /// All events since the first block that matters for the wallet.
    pub events: Vec<Event>,
    /// The commitments of all deposits and of what is left after payments.
    pub deposits: Tree,
    /// The labels of all approved deposits.
    pub approved: Tree,
}

impl Pool {
    /// `chain` has the events since block `from`. The older ones come from
    /// `previous`, the pool of the last sync.
    pub fn new(
        previous: Option<Self>,
        lists: Lists,
        chain: ChainState,
        from: u64,
        head: u64,
        first_leaf: usize,
    ) -> Self {
        let (mut events, deposits, approved) =
            previous.map(|pool| (pool.events, pool.deposits, pool.approved)).unwrap_or_default();
        events.retain(|event| event.block < from);
        events.extend(chain.events);

        let mut leaves = lists.state_tree_leaves.unwrap_or_else(|| deposits.into_leaves());
        leaves.truncate(chain.leaf_count);
        // The list can lag behind the chain. A reorganization can also
        // replace a leaf we already have, even when the size stays the same.
        for event in &events {
            if let EventKind::Leaf { index, leaf } = event.kind {
                if let Some(entry) = leaves.get_mut(index) {
                    *entry = leaf;
                } else if index == leaves.len() {
                    leaves.push(leaf);
                }
            }
        }
        Self {
            head,
            first_leaf,
            terms: chain.terms,
            events,
            deposits: if_root_is(chain.deposits_root, Tree::new(leaves)),
            approved: if_root_is(chain.approved_root, lists.asp_leaves.map_or(approved, Tree::new)),
        }
    }

    /// The deposit tree can be rebuilt from chain events alone.
    pub fn deposits_match(&self) -> bool {
        !self.deposits.leaves().is_empty()
    }

    /// Whether both lists give the roots that the chain has. If not, a new sync
    /// a moment later helps.
    pub fn lists_match(&self) -> bool {
        self.deposits_match() && !self.approved.leaves().is_empty()
    }
}

/// The lists come from a server, so they only count if they give the root that
/// the chain has.
fn if_root_is(root: Fr, tree: Tree) -> Tree {
    if tree.root() == root {
        tree
    } else {
        Tree::default()
    }
}
