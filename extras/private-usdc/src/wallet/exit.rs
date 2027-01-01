// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::slice::from_ref;

use super::{Transaction, Wallet};
use crate::{abi::Words, Amount, Error};

impl Wallet {
    /// Takes what is left of deposit number `deposit` back in public. The pool
    /// doesn't have to approve the deposit for that, and it keeps its fee. The
    /// contract only takes the transaction from the depositor.
    pub fn exit(&self, deposit: u64) -> Result<Transaction, Error> {
        // Sync runs again before creating the exit, so recheck the deposit
        // tree even if it matched when the user opened the page.
        if !self.pool()?.deposits_match() {
            return Err(Error::ListsDontMatch);
        }
        let note = self
            .notes
            .iter()
            .find(|note| note.deposit == deposit && note.value > Amount(0))
            .ok_or(Error::NothingToTakeBack)?;
        let prover = self.commitment_prover.as_ref().ok_or(Error::ProverNotLoaded)?;
        let secrets = self.keys.note(note.deposit, note.spends);
        let proof = prover.prove(&[
            ("value", &[note.value.0.into()]),
            ("label", &[note.label]),
            ("nullifier", from_ref(&secrets.nullifier)),
            ("secret", from_ref(&secrets.salt)),
        ])?;
        let call = Words::call("ragequit((uint256[2],uint256[2][2],uint256[2],uint256[4]))");
        Ok(Transaction::new(self.config.pool, proof.append_to(call)))
    }
}
