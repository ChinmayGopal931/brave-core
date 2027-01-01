/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_EXTRAS_PRIVATE_USDC_INCLUDE_SHIELD_H_
#define BRAVE_EXTRAS_PRIVATE_USDC_INCLUDE_SHIELD_H_

// A private USDC balance in the Privacy Pools of 0xbow.
//
// The library never uses the network or the disk and starts no thread. It says
// which requests it needs and the browser makes them, for example through Tor.
//
// Text is UTF-8 and amounts are decimal text in millionths of a USDC. Answers
// are JSON. An answer with the key "error" is a failure, also for a pointer
// that is NULL but may not be. Free every answer with shield_free().
//
// Use a wallet from one thread at a time, and not from the UI thread:
// shield_sync() and shield_load_prover() compute for about 0.2 seconds and
// shield_withdraw() for 1 to 4 seconds. shield_exit() is quicker.

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct ShieldWallet ShieldWallet;

// The 32-byte key at m/28784'/1'/account' of a BIP-39 seed. A wallet that has
// its own BIP-32 code can derive this key itself, so that the seed never comes
// here. Ends the program if a pointer is NULL.
void shield_key_from_seed(const uint8_t* seed,
                          size_t seed_len,
                          uint32_t account,
                          uint8_t key[32]);

// `config` is NULL for the USDC pool on Ethereum. With {"chainId":11155111} it
// is the one for test money on Sepolia. The JSON object can also replace the
// other values of a pool:
//   entrypoint, pool, token
//   otherPools       all other pools of the entrypoint, because deposits in
//                    them use up numbers too
//   lists, relayer   the URLs of the servers
//   startBlock       the first block that can have a deposit of this wallet
//   logRange         the most blocks that the node accepts in one eth_getLogs
// Returns NULL if the key or the JSON isn't valid.
ShieldWallet* shield_new(const uint8_t key[32], const char* config);

// Also overwrites the wallet's copy of the key. NULL is fine.
void shield_delete(ShieldWallet* wallet);

// NULL is fine.
void shield_free(char* text);

// Call it with NULL, make the requests, call it with the answers, and so on
// until there are no requests. If it fails, the balance stays as it was.
//   {"requests":[
//     {"method":"POST","url":"node","chainId":"0x1","headers":{...},
//      "body":"..."}, ...]}
// The url "node" stands for the wallet's own node for the chain. Other requests
// have no "chainId". `answers` is a JSON array with the bodies in the same
// order, or null for a request that failed. Only the first one, for the lists
// of deposits, may be missing.
char* shield_sync(ShieldWallet* wallet, const char* answers);

// {"chainId":"0x1","ready":"99500000","waiting":"0",
//  "notes":[{"deposit":0,"depositor":"0x...","value":"99500000",
//            "approved":true,"block":1}],"block":9,
//  "depositsMatchChain":true,"listsMatchChain":true,
//  "minimumDeposit":"25000000","depositFeeBps":50}
// Only "depositsMatchChain" is required to offer a public exit.
// "waiting" isn't approved yet, or not known to be if "listsMatchChain" is
// false. "block" and the last two are null until a sync was complete.
char* shield_balance(const ShieldWallet* wallet);

// {"transactions":[{"to":"0x...","data":"0x...","value":"0x0"}, ...],
//  "private":"99500000"}
// The public account has to send the two transactions in this order.
char* shield_deposit(const ShieldWallet* wallet, const char* amount);

// The request that asks the relayer for its fee, in the same form as the
// requests of shield_sync().
char* shield_quote(const ShieldWallet* wallet,
                   const char* to,
                   const char* amount);

// Takes the contents of the .zkey and the .wasm file of a circuit. "withdraw"
// is needed once before the first shield_withdraw(), "commitment" once before
// the first shield_exit(). Returns {}.
char* shield_load_prover(ShieldWallet* wallet,
                         const char* circuit,
                         const uint8_t* zkey,
                         size_t zkey_len,
                         const uint8_t* wasm,
                         size_t wasm_len);

// `quote` is the relayer's answer, or NULL for no fee.
//   {"receives":"39960000","fee":"40000","request":{...},
//    "transaction":{"to":"0x...","data":"0x...","value":"0x0"}}
// Send "request" to the relayer, or "transaction" from any account that has
// ETH.
char* shield_withdraw(const ShieldWallet* wallet,
                      const char* to,
                      const char* amount,
                      const char* quote);

// Takes a deposit back in public, with the number that shield_balance() gives
// it. The pool doesn't have to approve the deposit, and it keeps its fee.
//   {"to":"0x...","data":"0x...","value":"0x0"}
// The contract only takes the transaction from the depositor.
char* shield_exit(const ShieldWallet* wallet, uint64_t deposit);

#ifdef __cplusplus
}
#endif

#endif  // BRAVE_EXTRAS_PRIVATE_USDC_INCLUDE_SHIELD_H_
