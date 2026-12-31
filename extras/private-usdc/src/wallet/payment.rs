// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::slice::from_ref;

use ark_bn254::Fr;
use ruint::aliases::U256;
use serde::Serialize;
use serde_json::{json, Value};

use super::{Transaction, Wallet};
use crate::{
    abi::{parse_words, to_hex, Address, Withdrawal, Words},
    hash::keccak_field,
    note::Note,
    pool::Pool,
    prove::{Proof, Prover},
    request::Request,
    tree::{Tree, MAX_DEPTH},
    Amount, Bps, Error,
};

/// A payment that is ready to be sent.
#[derive(Debug, Serialize)]
pub struct Payment {
    /// What is left for the receiver.
    pub receives: Amount,
    pub fee: Amount,
    /// Makes the relayer send it.
    pub request: Request,
    /// The same payment for any account that has ETH.
    pub transaction: Transaction,
}

/// What the relayer wants for sending a payment.
struct Fee {
    receiver: Address,
    bps: Bps,
    /// The relayer's own signature of its quote. It wants that back.
    commitment: Value,
}

impl Fee {
    /// Reads the relayer's answer to [`Wallet::quote`] for a payment to `to`.
    fn from_quote(quote: &str, to: Address) -> Result<Self, Error> {
        let no_quote = || Error::NoQuote(quote.into());
        let mut json: Value = serde_json::from_str(quote)?;
        let commitment = json.get_mut("feeCommitment").ok_or_else(no_quote)?.take();
        let data = commitment.get("withdrawalData").and_then(Value::as_str);
        let [receiver, fee_receiver, bps] =
            data.and_then(parse_words).and_then(|w| w.try_into().ok()).ok_or_else(no_quote)?;
        if Address::try_from(receiver)? != to {
            return Err(Error::QuoteForOtherReceiver);
        }
        Ok(Self {
            receiver: fee_receiver.try_into()?,
            bps: bps.try_into().map_err(|_| Error::FeeTooHigh)?,
            commitment,
        })
    }

    fn none(to: Address) -> Self {
        Self { receiver: to, bps: Bps::default(), commitment: Value::Null }
    }
}

impl Wallet {
    /// The request that asks the relayer for its fee.
    pub fn quote(&self, to: Address, amount: Amount) -> Request {
        let body = json!({
            "chainId": format!("{:#x}", self.config.chain_id),
            "amount": amount,
            "asset": self.config.token,
            "recipient": to,
            "extraGas": false,
        });
        Request::post(format!("{}/quote", self.config.relayer), &body)
    }

    /// Needed once before [`Self::withdraw`].
    pub fn load_prover(&mut self, prover: Prover) {
        self.prover = Some(prover);
    }

    /// Makes the proof that takes `amount` out to `to`, which takes seconds of
    /// computing. `quote` is the relayer's answer to [`Self::quote`]. Without
    /// it there is no fee.
    pub fn withdraw(
        &self,
        to: Address,
        amount: Amount,
        quote: Option<&str>,
    ) -> Result<Payment, Error> {
        let pool = self.pool()?;
        if !pool.lists_match() {
            return Err(Error::ListsDontMatch);
        }
        let note = self.note_for(amount)?;
        let fee = quote.map_or_else(|| Ok(Fee::none(to)), |quote| Fee::from_quote(quote, to))?;
        if fee.bps > pool.terms.max_relay_fee {
            return Err(Error::FeeTooHigh);
        }
        let prover = self.prover.as_ref().ok_or(Error::ProverNotLoaded)?;

        let entrypoint = self.config.entrypoint;
        let scope = self.config.scope();
        let withdrawal = Withdrawal {
            processor: entrypoint,
            data: Words::default().address(to).address(fee.receiver).uint(fee.bps).bytes(),
        };
        // The proof only counts together with this receiver and this fee.
        let context = keccak_field(
            &Words::default().uint(U256::from(64)).uint(scope).withdrawal(&withdrawal).bytes(),
        );
        let proof = self.prove(prover, pool, note, amount, context)?;

        let fee_amount = fee.bps.of(amount);
        Ok(Payment {
            receives: Amount(amount.0 - fee_amount.0),
            fee: fee_amount,
            request: self.relay_request(&withdrawal, &proof, fee.commitment),
            transaction: Transaction::new(entrypoint, relay_call(&withdrawal, &proof, scope)),
        })
    }

    /// The smallest approved note that has `amount`.
    fn note_for(&self, amount: Amount) -> Result<&Note, Error> {
        if amount == Amount(0) {
            return Err(Error::InvalidAmount);
        }
        let approved = || self.notes.iter().filter(|note| self.is_approved(note.label));
        approved()
            .filter(|note| note.value >= amount)
            .min_by_key(|note| note.value)
            .ok_or_else(|| Error::PaymentTooLarge(approved().map(|n| n.value.0).max().unwrap_or(0)))
    }

    fn prove(
        &self,
        prover: &Prover,
        pool: &Pool,
        note: &Note,
        amount: Amount,
        context: Fr,
    ) -> Result<Proof, Error> {
        let position = |tree: &Tree, leaf: Fr| {
            tree.leaves().iter().position(|l| *l == leaf).ok_or(Error::ListsDontMatch)
        };
        let index = position(&pool.deposits, note.commitment)?;
        let approved_index = position(&pool.approved, note.label)?;
        let current = self.keys.note(note.deposit, note.spends);
        let next = self.keys.note(note.deposit, note.spends + 1);
        let depth = Fr::from(MAX_DEPTH as u64);
        prover.prove(&[
            ("withdrawnValue", &[amount.0.into()]),
            ("stateRoot", &[pool.deposits.root()]),
            ("stateTreeDepth", &[depth]),
            ("ASPRoot", &[pool.approved.root()]),
            ("ASPTreeDepth", &[depth]),
            ("context", &[context]),
            ("label", &[note.label]),
            ("existingValue", &[note.value.0.into()]),
            ("existingNullifier", from_ref(&current.nullifier)),
            ("existingSecret", from_ref(&current.salt)),
            ("newNullifier", from_ref(&next.nullifier)),
            ("newSecret", from_ref(&next.salt)),
            ("stateSiblings", &pool.deposits.siblings(index)),
            ("stateIndex", &[Fr::from(index as u64)]),
            ("ASPSiblings", &pool.approved.siblings(approved_index)),
            ("ASPIndex", &[Fr::from(approved_index as u64)]),
        ])
    }

    fn relay_request(
        &self,
        withdrawal: &Withdrawal,
        proof: &Proof,
        fee_commitment: Value,
    ) -> Request {
        let text = |value: &dyn ToString| value.to_string();
        let Proof { a, b, c, public } = proof;
        let body = json!({
            "chainId": format!("{:#x}", self.config.chain_id),
            "scope": Words::default().uint(self.config.scope()).hex(),
            "withdrawal": {
                "processooor": withdrawal.processor,
                "data": to_hex(&withdrawal.data),
            },
            "publicSignals": public.iter().map(|signal| text(signal)).collect::<Vec<_>>(),
            "proof": {
                "pi_a": [text(&a.x), text(&a.y), "1"],
                "pi_b": [
                    [text(&b.x.c0), text(&b.x.c1)],
                    [text(&b.y.c0), text(&b.y.c1)],
                    ["1", "0"],
                ],
                "pi_c": [text(&c.x), text(&c.y), "1"],
            },
            "feeCommitment": fee_commitment,
        });
        Request::post(format!("{}/request", self.config.relayer), &body)
    }
}

/// Calls `relay` of the Entrypoint.
fn relay_call(withdrawal: &Withdrawal, proof: &Proof, scope: Fr) -> Words {
    let Proof { a, b, c, public } = proof;
    let mut call = Words::call(
        "relay((address,bytes),(uint256[2],uint256[2][2],uint256[2],uint256[8]),uint256)",
    )
    // Where the withdrawal starts: after this word, the proof and the scope.
    .uint(U256::from(18 * 32));
    // The contract has the halves of the coordinates of `b` the other way
    // round.
    for coordinate in [a.x, a.y, b.x.c1, b.x.c0, b.y.c1, b.y.c0, c.x, c.y] {
        call = call.uint(coordinate);
    }
    for signal in public {
        call = call.uint(*signal);
    }
    call.uint(scope).withdrawal(withdrawal)
}
