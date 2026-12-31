/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_ZCASH_PIR_LIBRARY_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_ZCASH_PIR_LIBRARY_H_

#include <cstdint>
#include <optional>
#include <string>
#include <variant>

#include "base/threading/sequence_bound.h"

namespace base {
class FilePath;
}  // namespace base

namespace brave_wallet {

// One question about a transaction. It is asked in steps, because the caller
// makes every request.
class ZCashPirLookup {
 public:
  // The answer is the body of the response.
  struct Request {
    std::string url;
    // A request without a body is a GET.
    std::optional<std::string> body;
    size_t max_bytes = 0;
  };
  // The answer is the hash of this block, from another server.
  struct BlockHash {
    uint32_t height = 0;
  };
  struct Mined {
    uint32_t height = 0;
  };
  // No block up to `height` has the transaction.
  struct NotFound {
    uint32_t height = 0;
  };
  using Step = std::variant<Request, BlockHash, Mined, NotFound>;

  virtual ~ZCashPirLookup() = default;

  // Takes the answer for the last step. Returns null if the lookup failed.
  virtual std::optional<Step> Next(std::optional<std::string> answer) = 0;
};

// Loads the library of //brave/extras/zcash-pir from `dir` and asks `server`
// about `txid`. No block below `earliest_height` can have the transaction. All
// steps fail if the library can't be used.
base::SequenceBound<ZCashPirLookup> CreateZCashPirLookup(
    const base::FilePath& dir,
    const std::string& server,
    const std::string& txid,
    uint32_t earliest_height);

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_ZCASH_ZCASH_PIR_LIBRARY_H_
