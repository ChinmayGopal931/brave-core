// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

#ifndef BRAVE_EXTRAS_ZCASH_PIR_INCLUDE_ZCASH_PIR_H_
#define BRAVE_EXTRAS_ZCASH_PIR_INCLUDE_ZCASH_PIR_H_

// Finds out if a Zcash transaction is mined, without telling the server which
// one. The library never uses the network: it returns requests as JSON, and the
// caller sends them.

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// One question. Only one thread may use it, because it keeps its state between
// the calls.
typedef struct ZcashPirLookup ZcashPirLookup;

// `txid` is the text that block explorers show. No block below
// `earliest_height` can have the transaction. Returns null if `txid` is
// invalid. Delete the lookup with `zcash_pir_delete`.
ZcashPirLookup* zcash_pir_new(const char* server,
                              const char* txid,
                              uint32_t earliest_height);

void zcash_pir_delete(ZcashPirLookup* lookup);

// For the texts that `zcash_pir_next` returns.
void zcash_pir_free(char* text);

// Takes the answer for the last step, and returns the next one. `answer` is
// null in the first call, or if the last step failed. The steps are:
//   {"type":"request","url":"https://...","body":"0a0b...","maxBytes":1000}
//     Send this and return the body of the answer. With a "body", in
//     hexadecimal digits, it is a POST, otherwise a GET.
//   {"type":"blockHash","height":1}
//     Return the hash of this block, as block explorers show it. It has to come
//     from another server.
//   {"type":"mined","height":1}
//   {"type":"notFound","height":1}
//     No block up to this height has the transaction.
//   {"type":"error","message":"..."}
// The last three end the lookup.
char* zcash_pir_next(ZcashPirLookup* lookup,
                     const uint8_t* answer,
                     size_t answer_len);

#ifdef __cplusplus
}  // extern "C"
#endif

#endif  // BRAVE_EXTRAS_ZCASH_PIR_INCLUDE_ZCASH_PIR_H_
