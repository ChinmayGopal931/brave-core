// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::str::Utf8Error;

use ark_relations::gr1cs::SynthesisError;

/// Why a call failed.
#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("an argument is missing")]
    MissingArgument,
    #[error("a text is not UTF-8")]
    InvalidText(#[from] Utf8Error),
    #[error("the key is not valid")]
    InvalidKey,
    #[error("the address is not valid")]
    InvalidAddress,
    #[error("the amount is not valid")]
    InvalidAmount,
    #[error("the JSON is not valid: {0}")]
    InvalidJson(#[from] serde_json::Error),

    #[error("no sync is running")]
    NoSyncRunning,
    #[error("an answer is missing")]
    MissingAnswer,
    #[error("the node answered with an error: {0}")]
    NodeError(String),
    #[error("the node gave no valid {0}")]
    InvalidNodeAnswer(&'static str),
    #[error("the node says that the last block is {0}")]
    InvalidHead(u64),

    #[error("sync first")]
    NotSynced,
    #[error("the lists of deposits don't match the chain yet, sync again")]
    ListsDontMatch,
    #[error("the smallest deposit is {0}")]
    DepositTooSmall(u128),
    #[error("one payment can be at most {0}")]
    PaymentTooLarge(u128),
    #[error("the relayer gave no quote: {0}")]
    NoQuote(String),
    #[error("the quote is for another receiver")]
    QuoteForOtherReceiver,
    #[error("the relayer asks for more than the contract allows")]
    FeeTooHigh,

    #[error("there is nothing to take back from this deposit")]
    NothingToTakeBack,

    #[error("the circuit is not known")]
    UnknownCircuit,
    #[error("load the proving files first")]
    ProverNotLoaded,
    #[error("the {0} is not the published file")]
    WrongProvingFile(&'static str),
    #[error("the witness program failed: {0}")]
    WitnessProgram(#[from] wasmi::Error),
    #[error("the proof can't be made: {0}")]
    Proof(#[from] SynthesisError),
    #[error("the proof is not valid")]
    InvalidProof,
    #[error("there are no random numbers: {0}")]
    Random(#[from] getrandom::Error),
}
