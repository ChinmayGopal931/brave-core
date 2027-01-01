/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_EXTRAS_STEALTH_INCLUDE_STEALTH_H_
#define BRAVE_EXTRAS_STEALTH_INCLUDE_STEALTH_H_

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// Secret must point to 32 bytes. Keys are borrowed during the call.
// Clear all copies and discard the entire batch on failure.
typedef uint8_t WalletStealthAddress[20];
typedef uint8_t WalletStealthKey[32];
typedef uint8_t WalletStealthMeta[1250];
typedef void (*WalletStealthFound)(void* context,
                                   const WalletStealthAddress* address,
                                   const WalletStealthKey* key);

bool wallet_stealth_meta(const uint8_t* secret, WalletStealthMeta* out);
bool wallet_stealth_scan(const uint8_t* secret,
                         uint64_t chain_id,
                         uint32_t from,
                         uint32_t to,
                         const uint8_t* logs,
                         size_t length,
                         void* context,
                         WalletStealthFound found);

#ifdef __cplusplus
}
#endif

#endif  // BRAVE_EXTRAS_STEALTH_INCLUDE_STEALTH_H_
