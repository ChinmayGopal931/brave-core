// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! The append-only Merkle trees of the pool: one of all deposits and one of the
//! approved ones. They are "lean" trees: a node without a right neighbour moves
//! up unchanged.

use ark_bn254::Fr;
use ark_ff::Zero;

use crate::hash::poseidon;

/// The deepest tree that the circuit can handle.
pub const MAX_DEPTH: usize = 32;

#[derive(Default)]
pub struct Tree {
    /// The leaves come first and the root last.
    levels: Vec<Vec<Fr>>,
}

impl Tree {
    pub fn new(leaves: Vec<Fr>) -> Self {
        let mut levels = vec![leaves];
        while let Some(below) = levels.last()
            && below.len() > 1
        {
            let parent = |pair: &[Fr]| if pair.len() == 2 { poseidon(pair) } else { pair[0] };
            levels.push(below.chunks(2).map(parent).collect());
        }
        Self { levels }
    }

    pub fn leaves(&self) -> &[Fr] {
        self.levels.first().map_or(&[], |leaves| leaves)
    }

    pub fn into_leaves(self) -> Vec<Fr> {
        self.levels.into_iter().next().unwrap_or_default()
    }

    /// Zero for an empty tree, as in the contract.
    pub fn root(&self) -> Fr {
        self.levels.last().and_then(|level| level.first()).copied().unwrap_or_default()
    }

    /// The neighbours of leaf `index` on the way up. The circuit reads zero as
    /// "no neighbour".
    pub fn siblings(&self, index: usize) -> [Fr; MAX_DEPTH] {
        let mut siblings = [Fr::zero(); MAX_DEPTH];
        for (level, nodes) in self.levels.iter().enumerate() {
            if let Some(node) = nodes.get((index >> level) ^ 1) {
                siblings[level] = *node;
            }
        }
        siblings
    }
}
