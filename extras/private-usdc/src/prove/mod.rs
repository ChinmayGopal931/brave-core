// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! The proof for a withdrawal: Groth16 with the proving key and the witness
//! program that 0xbow published for its deployed verifier (`withdraw.zkey` and
//! `withdraw.wasm`).

mod reduction;
mod witness;
mod zkey;

use ark_bn254::{Bn254, Fr, G1Affine, G2Affine};
use ark_ff::PrimeField;
use ark_groth16::{prepare_verifying_key, Groth16, PreparedVerifyingKey};
use sha2::{Digest, Sha256};

use crate::Error;

use reduction::SnarkjsReduction;
use witness::WitnessProgram;
use zkey::ProvingKey;

// The same values as in `artifactHashes.ts` of @0xbow/privacy-pools-core-sdk
// 1.5.0.
const ZKEY_SHA256: &str = "2a893b42174c813566e5c40c715a8b90cd49fc4ecf384e3a6024158c3d6de677";
const WASM_SHA256: &str = "36cda22791def3d520a55c0fc808369cd5849532a75fab65686e666ed3d55c10";

type Groth16Prover = Groth16<Bn254, SnarkjsReduction>;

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
    /// Takes the contents of the two files.
    pub fn new(zkey: &[u8], wasm: &[u8]) -> Result<Self, Error> {
        let check = |name: &'static str, file: &[u8], sha256: &str| {
            let is_published = hex::encode(Sha256::digest(file)) == sha256;
            is_published.then_some(()).ok_or(Error::WrongProvingFile(name))
        };
        check("proving key", zkey, ZKEY_SHA256)?;
        check("witness program", wasm, WASM_SHA256)?;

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

fn random() -> Result<Fr, Error> {
    let mut bytes = [0; 64];
    getrandom::fill(&mut bytes)?;
    Ok(Fr::from_le_bytes_mod_order(&bytes))
}
