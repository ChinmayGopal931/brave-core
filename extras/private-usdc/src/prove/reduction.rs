// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use ark_ff::PrimeField;
use ark_groth16::r1cs_to_qap::{evaluate_constraint, R1CSToQAP};
use ark_poly::EvaluationDomain;
use ark_relations::gr1cs::{ConstraintSystemRef, Matrix, SynthesisError};

/// How snarkjs turns the constraints into the last part of the proof. After
/// `CircomReduction` in ark-circom (MIT or Apache-2.0), which can't be used
/// without its WebAssembly JIT compiler.
pub struct SnarkjsReduction;

impl R1CSToQAP for SnarkjsReduction {
    fn witness_map_from_matrices<F: PrimeField, D: EvaluationDomain<F>>(
        matrices: &[Matrix<F>],
        inputs: usize,
        constraints: usize,
        witness: &[F],
    ) -> Result<Vec<F>, SynthesisError> {
        let domain =
            D::new(constraints + inputs).ok_or(SynthesisError::PolynomialDegreeTooLarge)?;
        let twice = D::new(2 * domain.size()).ok_or(SynthesisError::PolynomialDegreeTooLarge)?;
        let to_odd_points = |mut values: Vec<F>| {
            domain.ifft_in_place(&mut values);
            D::distribute_powers(&mut values, twice.group_gen());
            domain.fft_in_place(&mut values);
            values
        };
        let evaluate = |matrix: &Matrix<F>| {
            let mut values: Vec<F> =
                matrix.iter().map(|row| evaluate_constraint(row, witness)).collect();
            values.resize(domain.size(), F::zero());
            values
        };
        let mut a = evaluate(&matrices[0]);
        let b = evaluate(&matrices[1]);
        let c = a.iter().zip(&b).map(|(a, b)| *a * b).collect();
        a[constraints..constraints + inputs].copy_from_slice(&witness[..inputs]);

        let (a, b, c) = (to_odd_points(a), to_odd_points(b), to_odd_points(c));
        Ok(a.iter().zip(&b).zip(&c).map(|((a, b), c)| *a * b - c).collect())
    }

    // Only needed to make a proving key.
    fn instance_map_with_evaluation<F: PrimeField, D: EvaluationDomain<F>>(
        _: ConstraintSystemRef<F>,
        _: &F,
    ) -> Result<(Vec<F>, Vec<F>, Vec<F>, F, usize, usize), SynthesisError> {
        Err(SynthesisError::MissingCS)
    }
    fn h_query_scalars<F: PrimeField, D: EvaluationDomain<F>>(
        _: usize,
        _: F,
        _: F,
        _: F,
    ) -> Result<Vec<F>, SynthesisError> {
        Err(SynthesisError::MissingCS)
    }
}
