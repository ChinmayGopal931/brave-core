// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

use std::{ffi::c_void, panic::catch_unwind, slice};

use crate::{meta_address, scan, META_BYTES};

/// # Safety
/// The caller owns two disjoint buffers of 32 and 1250 bytes for this call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn wallet_stealth_meta(
    secret: *const [u8; 32],
    out: *mut [u8; META_BYTES],
) -> bool {
    if secret.is_null() || out.is_null() {
        return false;
    }
    catch_unwind(|| {
        // SAFETY: The caller supplies the fixed-size buffers above.
        let Some(bytes) = meta_address(unsafe { &*secret }) else { return false };
        unsafe { out.write(bytes) };
        true
    })
    .unwrap_or(false)
}

type Found = extern "C" fn(*mut c_void, *const [u8; 20], *const [u8; 32]);

/// # Safety
/// Secret (32 bytes), logs (length bytes) and context remain valid throughout
/// this call. The callback only borrows its 20 and 32 byte inputs synchronously.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn wallet_stealth_scan(
    secret: *const [u8; 32],
    chain_id: u64,
    from: u32,
    to: u32,
    logs: *const u8,
    length: usize,
    context: *mut c_void,
    found: Option<Found>,
) -> bool {
    let Some(found) = found else { return false };
    if secret.is_null() || logs.is_null() || length > 4 * 1024 * 1024 || context.is_null() {
        return false;
    }
    catch_unwind(|| {
        // SAFETY: The two borrowed buffers are valid for this call.
        let (secret, json) = unsafe { (&*secret, slice::from_raw_parts(logs, length)) };
        scan(secret, chain_id, from, to, json, |address, key| {
            found(context, address, key);
        })
        .is_some()
    })
    .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ptr;

    #[test]
    fn bad_inputs_fail_before_the_receiver_writes_anything() {
        let mut out = [0x55; META_BYTES];
        // SAFETY: Null arguments are explicitly rejected by the ABI.
        unsafe {
            assert!(!wallet_stealth_meta(ptr::null(), &mut out));
            assert!(!wallet_stealth_meta(&[1; 32], ptr::null_mut()));
            assert!(!wallet_stealth_scan(&[1; 32], 1, 0, 0, ptr::null(), 0, ptr::null_mut(), None));
        }
        assert_eq!(out, [0x55; META_BYTES]);
    }
}
