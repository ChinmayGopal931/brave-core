// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

//! The C interface that `include/shield.h` describes.
//!
//! # Safety
//!
//! The caller promises for all functions here: a pointer is null, or it points
//! to what `shield.h` says and that stays valid and unchanged until the
//! function returns. A wallet comes from [`shield_new`], isn't deleted yet and
//! is used by one thread at a time.

use std::{
    ffi::{c_char, CStr, CString},
    panic::{catch_unwind, AssertUnwindSafe},
    ptr, slice,
    str::FromStr,
};

use serde::Serialize;
use serde_json::json;

use crate::{keys::key_from_seed, Config, Error, Prover, Wallet};

// The caller can use another thread for every call.
const _: () = {
    const fn assert_send<T: Send>() {}
    assert_send::<Wallet>();
};

/// Runs `call` and turns its result, its error or its panic into JSON. A panic
/// that left Rust would end the browser.
fn answer<T: Serialize>(call: impl FnOnce() -> Result<T, Error>) -> *mut c_char {
    let to_json = || Ok::<_, Error>(serde_json::to_string(&call()?)?);
    // The wallet can still be used after a panic. Only `continue_sync` changes
    // it in more than one step, and it takes the old pool out first, so that
    // the next sync starts from the beginning.
    let text = match catch_unwind(AssertUnwindSafe(to_json)) {
        Ok(Ok(text)) => text,
        Ok(Err(error)) => json!({ "error": error.to_string() }).to_string(),
        Err(_) => json!({ "error": "internal error" }).to_string(),
    };
    CString::new(text).map_or(ptr::null_mut(), CString::into_raw)
}

/// # Safety
/// `text` is null or ends with a zero byte and stays unchanged for `'a`.
unsafe fn text<'a>(text: *const c_char) -> Result<Option<&'a str>, Error> {
    if text.is_null() {
        return Ok(None);
    }
    Ok(Some(unsafe { CStr::from_ptr(text) }.to_str()?))
}

/// # Safety
/// As for [`text`].
unsafe fn parse<T: FromStr<Err = Error>>(value: *const c_char) -> Result<T, Error> {
    unsafe { text(value) }?.ok_or(Error::MissingArgument)?.parse()
}

/// # Safety
/// `data` is null or has `length` bytes that stay unchanged for `'a`.
unsafe fn bytes<'a>(data: *const u8, length: usize) -> Result<&'a [u8], Error> {
    if data.is_null() {
        return Err(Error::MissingArgument);
    }
    Ok(unsafe { slice::from_raw_parts(data, length) })
}

/// A null pointer ends the program, because the caller couldn't tell that `key`
/// isn't set.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_key_from_seed(
    seed: *const u8,
    seed_len: usize,
    account: u32,
    key: *mut u8,
) {
    assert!(!key.is_null());
    let derived = key_from_seed(unsafe { bytes(seed, seed_len) }.expect("a seed"), account);
    unsafe { key.cast::<[u8; 32]>().write(*derived) };
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_new(key: *const u8, config: *const c_char) -> *mut Wallet {
    let new = || {
        let key = unsafe { key.cast::<[u8; 32]>().as_ref() }.ok_or(Error::MissingArgument)?;
        let config = match unsafe { text(config) }? {
            Some(json) => Config::from_json(json)?,
            None => Config::default(),
        };
        Wallet::new(key, config)
    };
    match catch_unwind(AssertUnwindSafe(new)) {
        Ok(Ok(wallet)) => Box::into_raw(Box::new(wallet)),
        _ => ptr::null_mut(),
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_delete(wallet: *mut Wallet) {
    if !wallet.is_null() {
        drop(unsafe { Box::from_raw(wallet) });
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_free(text: *mut c_char) {
    if !text.is_null() {
        drop(unsafe { CString::from_raw(text) });
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_sync(wallet: *mut Wallet, answers: *const c_char) -> *mut c_char {
    answer(|| {
        let wallet = unsafe { wallet.as_mut() }.ok_or(Error::MissingArgument)?;
        let requests = match unsafe { text(answers) }? {
            Some(answers) => wallet.continue_sync(answers)?,
            None => wallet.start_sync(),
        };
        Ok(json!({ "requests": requests }))
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_balance(wallet: *const Wallet) -> *mut c_char {
    answer(|| {
        let wallet = unsafe { wallet.as_ref() }.ok_or(Error::MissingArgument)?;
        Ok(wallet.balance())
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_deposit(
    wallet: *const Wallet,
    amount: *const c_char,
) -> *mut c_char {
    answer(|| {
        let wallet = unsafe { wallet.as_ref() }.ok_or(Error::MissingArgument)?;
        wallet.deposit(unsafe { parse(amount) }?)
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_quote(
    wallet: *const Wallet,
    to: *const c_char,
    amount: *const c_char,
) -> *mut c_char {
    answer(|| {
        let wallet = unsafe { wallet.as_ref() }.ok_or(Error::MissingArgument)?;
        Ok(wallet.quote(unsafe { parse(to) }?, unsafe { parse(amount) }?))
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_load_prover(
    wallet: *mut Wallet,
    circuit: *const c_char,
    zkey: *const u8,
    zkey_len: usize,
    wasm: *const u8,
    wasm_len: usize,
) -> *mut c_char {
    answer(|| {
        let wallet = unsafe { wallet.as_mut() }.ok_or(Error::MissingArgument)?;
        let circuit = unsafe { parse(circuit) }?;
        let (zkey, wasm) = unsafe { (bytes(zkey, zkey_len)?, bytes(wasm, wasm_len)?) };
        wallet.load_prover(circuit, Prover::new(circuit, zkey, wasm)?);
        Ok(json!({}))
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_withdraw(
    wallet: *const Wallet,
    to: *const c_char,
    amount: *const c_char,
    quote: *const c_char,
) -> *mut c_char {
    answer(|| {
        let wallet = unsafe { wallet.as_ref() }.ok_or(Error::MissingArgument)?;
        let (to, amount, quote) = unsafe { (parse(to)?, parse(amount)?, text(quote)?) };
        wallet.withdraw(to, amount, quote)
    })
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn shield_exit(wallet: *const Wallet, deposit: u64) -> *mut c_char {
    answer(|| {
        let wallet = unsafe { wallet.as_ref() }.ok_or(Error::MissingArgument)?;
        wallet.exit(deposit)
    })
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;

    const KEY: [u8; 32] = [1; 32];

    fn new_wallet(key: &[u8; 32], config: &str) -> *mut Wallet {
        let config = CString::new(config).unwrap();
        unsafe { shield_new(key.as_ptr(), config.as_ptr()) }
    }

    fn read(answer: *mut c_char) -> Value {
        let value = serde_json::from_slice(unsafe { CStr::from_ptr(answer) }.to_bytes()).unwrap();
        unsafe { shield_free(answer) };
        value
    }

    #[test]
    fn sync_takes_null_for_the_first_round() {
        let config = r#"{ "chainId": 5, "lists": "https://lists.example", "startBlock": 7 }"#;
        let wallet = new_wallet(&KEY, config);
        let first = read(unsafe { shield_sync(wallet, ptr::null()) });
        assert_eq!(first["requests"][0]["method"], "GET");
        assert_eq!(first["requests"][0]["url"], "https://lists.example/5/public/mt-leaves");
        assert_eq!(first["requests"][0].get("body"), None);
        assert_eq!(first["requests"][1]["method"], "POST");
        assert_eq!(first["requests"][1]["url"], "node");
        assert_eq!(first["requests"][1]["chainId"], "0x5");
        assert_eq!(first["requests"][1]["headers"], json!({ "Content-Type": "application/json" }));

        let answers = cr#"[null, { "result": "0x7" }]"#;
        let second = read(unsafe { shield_sync(wallet, answers.as_ptr()) });
        assert_eq!(second["requests"].as_array().unwrap().len(), 5);
        unsafe { shield_delete(wallet) };
    }

    #[test]
    fn new_refuses_invalid_keys_and_configs() {
        assert!(unsafe { shield_new(ptr::null(), ptr::null()) }.is_null());
        assert!(new_wallet(&[0; 32], "{}").is_null());
        for config in [
            "",
            "{",
            r#"{ "lists": 1 }"#,
            r#"{ "list": "https://lists.example" }"#,
            r#"{ "logRange": 0 }"#,
            r#"{ "pool": "0x12" }"#,
        ] {
            assert!(new_wallet(&KEY, config).is_null(), "{config}");
        }
    }

    #[test]
    fn null_is_an_error_and_not_a_crash() {
        let missing = json!({ "error": "an argument is missing" });
        let (null, one) = (ptr::null(), c"1".as_ptr());
        let to = c"0x1111111111111111111111111111111111111111".as_ptr();
        let (data, length) = (KEY.as_ptr(), KEY.len());
        unsafe {
            let wallet = ptr::null_mut();
            assert_eq!(read(shield_sync(wallet, null)), missing);
            assert_eq!(read(shield_balance(wallet)), missing);
            assert_eq!(read(shield_deposit(wallet, one)), missing);
            assert_eq!(read(shield_quote(wallet, to, one)), missing);
            let load = |wallet, circuit, zkey, wasm| {
                read(shield_load_prover(wallet, circuit, zkey, length, wasm, length))
            };
            let circuit = c"withdraw".as_ptr();
            assert_eq!(load(wallet, circuit, data, data), missing);
            assert_eq!(read(shield_withdraw(wallet, to, one, null)), missing);
            assert_eq!(read(shield_exit(wallet, 0)), missing);
            shield_delete(wallet);
            shield_free(ptr::null_mut());

            let wallet = new_wallet(&KEY, "{}");
            assert_eq!(read(shield_deposit(wallet, null)), missing);
            assert_eq!(read(shield_quote(wallet, null, one)), missing);
            assert_eq!(read(shield_quote(wallet, to, null)), missing);
            assert_eq!(load(wallet, null, data, data), missing);
            assert_eq!(load(wallet, circuit, ptr::null(), data), missing);
            assert_eq!(load(wallet, circuit, data, ptr::null()), missing);
            assert_eq!(
                load(wallet, c"other".as_ptr(), data, data),
                json!({ "error": "the circuit is not known" })
            );
            assert_eq!(read(shield_withdraw(wallet, null, one, null)), missing);
            assert_eq!(read(shield_withdraw(wallet, to, null, null)), missing);
            shield_delete(wallet);
        }
    }

    #[test]
    fn other_errors_are_json() {
        let wallet = new_wallet(&KEY, "{}");
        for (to, amount) in [
            (c"0x11", c"1"),
            (c"1111111111111111111111111111111111111111", c"1"),
            (c"0x1111111111111111111111111111111111111111", c"-1"),
            (c"0x1111111111111111111111111111111111111111", c"\xff"),
        ] {
            let answer = read(unsafe { shield_quote(wallet, to.as_ptr(), amount.as_ptr()) });
            assert!(answer["error"].is_string(), "{to:?} {amount:?}");
        }
        unsafe { shield_delete(wallet) };
    }

    #[test]
    fn a_panic_is_an_error() {
        let panic = || -> Result<(), Error> { panic!("on purpose") };
        assert_eq!(read(answer(panic)), json!({ "error": "internal error" }));
    }

    #[test]
    fn key_from_seed_fills_the_key() {
        let mut key = [0; 32];
        unsafe { shield_key_from_seed(c"seed".as_ptr().cast(), 4, 1, key.as_mut_ptr()) };
        assert_eq!(key, *key_from_seed(b"seed", 1));
    }
}
