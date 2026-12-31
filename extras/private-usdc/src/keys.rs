// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! The secrets of the notes, derived as the Kohaku Privacy Pools plugin
//! (`@kohaku-eth/privacy-pools`) derives them by default, so the same recovery
//! phrase finds the same private balance there.
//!
//! One key at `m/28784'/1'/account'` signs an EIP-712 message per note. The two
//! secrets of the note are hashes of that signature. No key of a public account
//! is involved.

use ark_bn254::Fr;
use ark_ff::PrimeField;
use hmac::{Hmac, Mac};
use k256::{ecdsa::SigningKey, elliptic_curve::ops::Reduce, Scalar};
use ruint::aliases::U256;
use sha2::Sha512;
use zeroize::{ZeroizeOnDrop, Zeroizing};

use crate::{
    abi::{Address, Words},
    hash::{keccak, poseidon},
    Error,
};

type Key = Zeroizing<[u8; 32]>;

/// The key at `m/28784'/1'/account'` of a BIP-39 seed.
pub fn key_from_seed(seed: &[u8], account: u32) -> Key {
    let hmac = |key: &[u8], data: &[&[u8]]| {
        let mut mac = Hmac::<Sha512>::new_from_slice(key).expect("any key length");
        data.iter().for_each(|part| mac.update(part));
        let out = Zeroizing::new(<[u8; 64]>::from(mac.finalize().into_bytes()));
        let half =
            |range: std::ops::Range<usize>| Key::new(out[range].try_into().expect("32 bytes"));
        (half(0..32), half(32..64))
    };
    let (mut key, mut chain) = hmac(b"Bitcoin seed", &[seed]);
    for index in [28784, 1, account] {
        let (tweak, next) = hmac(&chain[..], &[&[0], &key[..], &(index | 1 << 31).to_be_bytes()]);
        let scalar =
            |bytes: &[u8; 32]| <Scalar as Reduce<k256::U256>>::reduce_bytes(&(*bytes).into());
        key = Key::new((scalar(&tweak) + scalar(&key)).to_bytes().into());
        chain = next;
    }
    key
}

/// The two secrets of a note and the two hashes of them that the chain shows.
#[derive(ZeroizeOnDrop)]
pub struct Secrets {
    pub nullifier: Fr,
    pub salt: Fr,
    pub precommitment: Fr,
    pub nullifier_hash: Fr,
}

pub struct Keys {
    signer: SigningKey,
    domain: [u8; 32],
}

impl Keys {
    pub fn new(key: &[u8; 32], chain_id: u64, entrypoint: Address) -> Result<Self, Error> {
        let domain = Words::default()
            .hash(keccak(&[
                b"EIP712Domain(string name,string version,uint256 chainId,",
                b"address verifyingContract,bytes32 salt)",
            ]))
            .hash(keccak(&[b"PrivacyPools Keychain"]))
            .hash(keccak(&[b"1"]))
            .uint(U256::from(chain_id))
            .address(entrypoint)
            .hash(keccak(&[b"privacypools"]))
            .bytes();
        let signer = SigningKey::from_slice(key).map_err(|_| Error::InvalidKey)?;
        Ok(Self { signer, domain: keccak(&[&domain]) })
    }

    /// The secrets of the note that is left of deposit number `deposit` after
    /// `spends` payments.
    pub fn note(&self, deposit: u64, spends: u64) -> Secrets {
        let message = Words::default()
            .hash(keccak(&[b"PrivacyPoolNote(uint64 depositIndex,uint64 secretIndex)"]))
            .uint(U256::from(deposit))
            .uint(U256::from(spends))
            .bytes();
        let digest = keccak(&[b"\x19\x01", &self.domain, &keccak(&[&message])]);

        // RFC 6979: the same message always gives the same signature.
        let (signature, _) = self.signer.sign_prehash_recoverable(&digest).expect("32 bytes");
        let signature = Zeroizing::new(<[u8; 64]>::from(signature.to_bytes()));
        let secret = |tag: &[u8]| {
            let hash = Zeroizing::new(keccak(&[tag, &signature[..]]));
            Fr::from_be_bytes_mod_order(&hash[..31])
        };

        let (nullifier, salt) = (secret(b"nullifier"), secret(b"salt"));
        Secrets {
            nullifier,
            salt,
            precommitment: poseidon(&[nullifier, salt]),
            nullifier_hash: poseidon(&[nullifier]),
        }
    }
}
