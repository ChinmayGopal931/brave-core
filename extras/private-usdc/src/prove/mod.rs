// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! The proofs that spend a note: Groth16 with the proving keys and the witness
//! programs that 0xbow published for its deployed verifiers.

mod reduction;
mod witness;
mod zkey;

use std::str::FromStr;

use ark_bn254::{Bn254, Fr, G1Affine, G2Affine};
use ark_ff::PrimeField;
use ark_groth16::{prepare_verifying_key, Groth16, PreparedVerifyingKey};
use sha2::{Digest, Sha256};

use crate::{abi::Words, Error};

use reduction::SnarkjsReduction;
use witness::WitnessProgram;
use zkey::ProvingKey;

// The proving key and the witness program of 0xbow that `build.py` downloads.
const WITHDRAWAL_SHA256: [&str; 2] = [
    "2a893b42174c813566e5c40c715a8b90cd49fc4ecf384e3a6024158c3d6de677",
    "36cda22791def3d520a55c0fc808369cd5849532a75fab65686e666ed3d55c10",
];
const COMMITMENT_SHA256: [&str; 2] = [
    "494ae92d64098fda2a5649690ddc5821fcd7449ca5fe8ef99ee7447544d7e1f3",
    "254d2130607182fd6fd1aee67971526b13cfe178c88e360da96dce92663828d8",
];

type Groth16Prover = Groth16<Bn254, SnarkjsReduction>;

/// What a proof is for. The names are those of 0xbow's files.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Circuit {
    /// Takes a part of an approved note out in private.
    Withdrawal,
    /// Shows whose note it is, so that its depositor gets it back in public.
    Commitment,
}

impl Circuit {
    /// Of the proving key and of the witness program.
    fn sha256(self) -> [&'static str; 2] {
        match self {
            Self::Withdrawal => WITHDRAWAL_SHA256,
            Self::Commitment => COMMITMENT_SHA256,
        }
    }
}

impl FromStr for Circuit {
    type Err = Error;

    fn from_str(name: &str) -> Result<Self, Error> {
        match name {
            "withdraw" => Ok(Self::Withdrawal),
            "commitment" => Ok(Self::Commitment),
            _ => Err(Error::UnknownCircuit),
        }
    }
}

pub struct Prover {
    key: ProvingKey,
    verifying_key: PreparedVerifyingKey<Bn254>,
    witness_program: WitnessProgram,
}

pub(crate) struct Proof {
    pub a: G1Affine,
    pub b: G2Affine,
    pub c: G1Affine,
    /// What the verifier has to know, with the outputs of the circuit first.
    pub public: Vec<Fr>,
}

impl Prover {
    /// Takes the contents of the two files of `circuit`.
    pub fn new(circuit: Circuit, zkey: &[u8], wasm: &[u8]) -> Result<Self, Error> {
        let check = |name: &'static str, file: &[u8], sha256: &str| {
            let is_published = hex::encode(Sha256::digest(file)) == sha256;
            is_published.then_some(()).ok_or(Error::WrongProvingFile(name))
        };
        let [zkey_sha256, wasm_sha256] = circuit.sha256();
        check("proving key", zkey, zkey_sha256)?;
        check("witness program", wasm, wasm_sha256)?;

        let key = ProvingKey::read(zkey);
        Ok(Self {
            verifying_key: prepare_verifying_key(&key.groth16.vk),
            key,
            witness_program: WitnessProgram::new(wasm)?,
        })
    }

    /// `inputs` are the signals of the circuit by name.
    pub(crate) fn prove(&self, inputs: &[(&str, &[Fr])]) -> Result<Proof, Error> {
        let witness = self.witness_program.run(inputs)?;
        // The first one is always 1.
        let public_count = self.key.groth16.vk.gamma_abc_g1.len();
        let proof = Groth16Prover::create_proof_with_reduction_and_matrices(
            &self.key.groth16,
            random()?,
            random()?,
            &self.key.matrices,
            public_count,
            self.key.constraint_count,
            &witness,
        )?;
        let public = witness[1..public_count].to_vec();
        if !Groth16Prover::verify_proof(&self.verifying_key, &proof, &public)? {
            return Err(Error::InvalidProof);
        }
        Ok(Proof { a: proof.a, b: proof.b, c: proof.c, public })
    }
}

impl Proof {
    /// Adds the proof to a call of a contract, with its public signals.
    pub fn append_to(&self, mut call: Words) -> Words {
        let Self { a, b, c, public } = self;
        // The contract has the halves of the coordinates of `b` the other way
        // round.
        for coordinate in [a.x, a.y, b.x.c1, b.x.c0, b.y.c1, b.y.c0, c.x, c.y] {
            call = call.uint(coordinate);
        }
        for signal in public {
            call = call.uint(*signal);
        }
        call
    }
}

fn random() -> Result<Fr, Error> {
    let mut bytes = [0; 64];
    getrandom::fill(&mut bytes)?;
    Ok(Fr::from_le_bytes_mod_order(&bytes))
}
