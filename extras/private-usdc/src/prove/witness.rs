// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use ark_bn254::Fr;
use ark_ff::{BigInteger, PrimeField};
use wasmi::{Engine, Error, Instance, Linker, Memory, Module, Store};
use zeroize::{Zeroize, Zeroizing};

/// The circuit's own program, which circom compiled to WebAssembly. It computes
/// all signals of the circuit from the inputs.
pub struct WitnessProgram {
    engine: Engine,
    module: Module,
}

impl WitnessProgram {
    pub fn new(wasm: &[u8]) -> Result<Self, Error> {
        let engine = Engine::default();
        let module = Module::new(&engine, wasm)?;
        Ok(Self { engine, module })
    }

    pub fn run(&self, inputs: &[(&str, &[Fr])]) -> Result<Zeroizing<Vec<Fr>>, Error> {
        let mut linker = Linker::new(&self.engine);
        linker.func_wrap("runtime", "exceptionHandler", |code: i32| {
            Err::<(), _>(Error::new(format!("the inputs are refused, error {code}")))
        })?;
        for name in ["printErrorMessage", "writeBufferMessage", "showSharedRWMemory"] {
            linker.func_wrap("runtime", name, || {})?;
        }

        let mut store = Store::new(&self.engine, ());
        let program = linker.instantiate_and_start(&mut store, &self.module)?;
        let memory =
            program.get_memory(&store, "memory").ok_or_else(|| Error::new("there is no memory"))?;
        let witness = compute(&mut store, program, memory, inputs);
        // The inputs have the secrets of the notes.
        memory.data_mut(&mut store).zeroize();
        witness
    }
}

fn compute(
    store: &mut Store<()>,
    program: Instance,
    memory: Memory,
    inputs: &[(&str, &[Fr])],
) -> Result<Zeroizing<Vec<Fr>>, Error> {
    // Values go in and out through this place.
    let shared = program
        .get_typed_func::<(), i32>(&*store, "getSharedRWMemoryStart")?
        .call(&mut *store, ())? as usize;

    program.get_typed_func::<i32, ()>(&*store, "init")?.call(&mut *store, 1)?;
    let set_input = program.get_typed_func::<(i32, i32, i32), ()>(&*store, "setInputSignal")?;
    for (name, values) in inputs {
        let id = signal_id(name);
        for (i, value) in values.iter().enumerate() {
            let bytes = Zeroizing::new(value.into_bigint().to_bytes_le());
            memory.write(&mut *store, shared, &bytes)?;
            set_input.call(&mut *store, ((id >> 32) as i32, id as i32, i as i32))?;
        }
    }

    let size =
        program.get_typed_func::<(), i32>(&*store, "getWitnessSize")?.call(&mut *store, ())?;
    let get = program.get_typed_func::<i32, ()>(&*store, "getWitness")?;
    let mut witness = Zeroizing::new(Vec::with_capacity(size as usize));
    for i in 0..size {
        get.call(&mut *store, i)?;
        let mut bytes = Zeroizing::new([0; 32]);
        memory.read(&*store, shared, &mut bytes[..])?;
        witness.push(Fr::from_le_bytes_mod_order(&bytes[..]));
    }
    Ok(witness)
}

/// circom finds a signal by the FNV-1a hash of its name.
fn signal_id(name: &str) -> u64 {
    name.bytes().fold(0xcbf2_9ce4_8422_2325, |hash, byte| {
        (hash ^ u64::from(byte)).wrapping_mul(0x100_0000_01b3)
    })
}
