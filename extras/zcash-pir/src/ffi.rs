// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! The C interface that `include/zcash_pir.h` describes.
//!
//! # Safety
//!
//! The caller promises for all functions here: a pointer is null, or it points
//! to what `zcash_pir.h` says and that stays valid and unchanged until the
//! function returns. A lookup comes from [`zcash_pir_new`], isn't deleted yet
//! and only one thread ever uses it.

use std::{
    ffi::{c_char, CStr, CString},
    panic::{catch_unwind, AssertUnwindSafe},
    ptr, slice,
};

use serde_json::json;

use crate::Lookup;

#[unsafe(no_mangle)]
pub unsafe extern "C" fn zcash_pir_new(
    server: *const c_char,
    txid: *const c_char,
    earliest_height: u32,
) -> *mut Lookup {
    if server.is_null() || txid.is_null() {
        return ptr::null_mut();
    }
    let (server, txid) = unsafe { (CStr::from_ptr(server), CStr::from_ptr(txid)) };
    catch_unwind(|| Lookup::new(server.to_str().ok()?, txid.to_str().ok()?, earliest_height))
        .ok()
        .flatten()
        .map_or(ptr::null_mut(), |lookup| Box::into_raw(Box::new(lookup)))
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn zcash_pir_delete(lookup: *mut Lookup) {
    if !lookup.is_null() {
        drop(unsafe { Box::from_raw(lookup) });
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn zcash_pir_free(text: *mut c_char) {
    if !text.is_null() {
        drop(unsafe { CString::from_raw(text) });
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn zcash_pir_next(
    lookup: *mut Lookup,
    answer: *const u8,
    answer_len: usize,
) -> *mut c_char {
    let error = |message: String| json!({ "type": "error", "message": message });
    let answer =
        (!answer.is_null()).then(|| unsafe { slice::from_raw_parts(answer, answer_len) }.to_vec());
    let step = match unsafe { lookup.as_mut() } {
        // A panic that left Rust would end the browser. The lookup is of no use
        // afterwards, but it can still be deleted.
        Some(lookup) => catch_unwind(AssertUnwindSafe(|| match lookup.next(answer) {
            Ok(step) => json!(step),
            Err(e) => error(e.to_string()),
        }))
        .unwrap_or_else(|_| error("internal error".into())),
        None => error("no lookup".into()),
    };
    CString::new(step.to_string()).map_or(ptr::null_mut(), CString::into_raw)
}
