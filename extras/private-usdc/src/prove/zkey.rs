// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use ark_bn254::{Bn254, Fq, Fq2, Fr, G1Affine, G2Affine};
use ark_ff::{BigInt, PrimeField, Zero};
use ark_groth16::VerifyingKey;
use ark_relations::gr1cs::Matrix;

/// What arkworks needs of a snarkjs proving key.
pub struct ProvingKey {
    pub groth16: ark_groth16::ProvingKey<Bn254>,
    pub matrices: [Matrix<Fr>; 2],
    pub constraint_count: usize,
}

impl ProvingKey {
    /// Panics if `file` isn't a proving key, so check its hash first.
    pub fn read(file: &[u8]) -> Self {
        let mut sections = [&file[..0]; 11];
        let mut rest = Reader(&file[8..]);
        for _ in 0..rest.int() {
            let id = rest.int();
            let length = rest.int() + (rest.int() << 32);
            sections[id] = rest.take(length);
        }
        let section = |id: usize| Reader(sections[id]);

        let mut header = section(2);
        header.take(2 * (4 + 32));
        let (variables, public, domain) = (header.int(), header.int(), header.int());
        let (alpha_g1, beta_g1, beta_g2) = (header.g1(), header.g1(), header.g2());
        let (gamma_g2, delta_g1, delta_g2) = (header.g2(), header.g1(), header.g2());

        let mut entries = section(4);
        let mut matrices = [vec![vec![]; domain], vec![vec![]; domain]];
        let mut rows = 0;
        for _ in 0..entries.int() {
            let (matrix, row, column) = (entries.int(), entries.int(), entries.int());
            // Stored multiplied by R twice. arkworks wants it once.
            let value = Fr::new_unchecked(Fr::new_unchecked(entries.words()).into_bigint());
            matrices[matrix][row].push((value, column));
            rows = rows.max(row + 1);
        }
        // The last rows are the public inputs, which arkworks adds itself.
        let constraint_count = rows - public - 1;
        matrices.iter_mut().for_each(|matrix| matrix.truncate(constraint_count));

        let g1 = |id: usize, count: usize| {
            let mut points = section(id);
            (0..count).map(|_| points.g1()).collect::<Vec<_>>()
        };
        let g2 = |id: usize, count: usize| {
            let mut points = section(id);
            (0..count).map(|_| points.g2()).collect::<Vec<_>>()
        };
        let gamma_abc_g1 = g1(3, public + 1);
        let groth16 = ark_groth16::ProvingKey {
            vk: VerifyingKey { alpha_g1, beta_g2, gamma_g2, delta_g2, gamma_abc_g1 },
            beta_g1,
            delta_g1,
            a_query: g1(5, variables),
            b_g1_query: g1(6, variables),
            b_g2_query: g2(7, variables),
            l_query: g1(8, variables - public - 1),
            h_query: g1(9, domain),
        };
        Self { groth16, matrices, constraint_count }
    }
}

struct Reader<'a>(&'a [u8]);

impl<'a> Reader<'a> {
    fn take(&mut self, length: usize) -> &'a [u8] {
        let (taken, rest) = self.0.split_at(length);
        self.0 = rest;
        taken
    }

    fn int(&mut self) -> usize {
        u32::from_le_bytes(self.take(4).try_into().expect("4 bytes")) as usize
    }

    fn words(&mut self) -> BigInt<4> {
        let bytes = self.take(32);
        BigInt(std::array::from_fn(|i| {
            u64::from_le_bytes(bytes[8 * i..8 * i + 8].try_into().expect("8 bytes"))
        }))
    }

    fn fq(&mut self) -> Fq {
        // Already in Montgomery form.
        Fq::new_unchecked(self.words())
    }

    fn fq2(&mut self) -> Fq2 {
        Fq2::new(self.fq(), self.fq())
    }

    fn g1(&mut self) -> G1Affine {
        let (x, y) = (self.fq(), self.fq());
        if x.is_zero() && y.is_zero() {
            G1Affine::identity()
        } else {
            G1Affine::new_unchecked(x, y)
        }
    }

    fn g2(&mut self) -> G2Affine {
        let (x, y) = (self.fq2(), self.fq2());
        if x.is_zero() && y.is_zero() {
            G2Affine::identity()
        } else {
            G2Affine::new_unchecked(x, y)
        }
    }
}
