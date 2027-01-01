/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_H_

#include <cstdint>
#include <optional>
#include <string>
#include <vector>

#include "base/containers/flat_map.h"
#include "brave/components/brave_wallet/common/wallet_shield.mojom.h"
#include "url/gurl.h"

namespace brave_wallet {

// An HTTP request that a `ShieldedWallet` needs an answer to.
struct ShieldedRequest {
  ShieldedRequest();
  ShieldedRequest(const ShieldedRequest&);
  ShieldedRequest& operator=(const ShieldedRequest&);
  ShieldedRequest(ShieldedRequest&&);
  ShieldedRequest& operator=(ShieldedRequest&&);
  ~ShieldedRequest();

  std::string method;
  // Not set if the request is for the user's node for `chain_id`.
  std::optional<GURL> url;
  std::string chain_id;
  base::flat_map<std::string, std::string> headers;
  std::optional<std::string> body;
};

// A payment that is ready to be sent.
struct PreparedShieldedPayment {
  PreparedShieldedPayment();
  PreparedShieldedPayment(PreparedShieldedPayment&&);
  PreparedShieldedPayment& operator=(PreparedShieldedPayment&&);
  ~PreparedShieldedPayment();

  mojom::ShieldedPaymentPtr payment;
  // Makes the relayer send it.
  ShieldedRequest request;
};

// Holds the user's key, finds the deposits and payments that belong to it and
// makes the proofs that spend them. It never uses the network itself: it
// returns the requests and takes the answers. All calls can block.
class ShieldedWallet {
 public:
  using Requests = std::vector<ShieldedRequest>;
  using Answers = std::vector<std::optional<std::string>>;

  virtual ~ShieldedWallet() = default;

  // Returns the first requests of a new sync.
  virtual std::optional<Requests> StartSync() = 0;

  // Takes the answers to the last requests, in the same order, and returns the
  // next requests. There are none if the sync is complete.
  virtual std::optional<Requests> ContinueSync(const Answers& answers) = 0;

  // The balance of the last complete sync. Null if there was none, or if the
  // lists of the pool didn't match the chain.
  virtual mojom::ShieldedBalancePtr GetBalance() = 0;

  // Empty if the deposit can't be made.
  virtual std::vector<mojom::ShieldTransactionPtr> CreateDeposit(
      const std::string& amount) = 0;

  // Makes the proof that takes a deposit back. Null if that failed.
  virtual mojom::ShieldTransactionPtr CreateExit(uint32_t deposit) = 0;

  // Returns the request that asks the relayer for its fee.
  virtual std::optional<ShieldedRequest> CreateQuoteRequest(
      const std::string& to,
      const std::string& amount) = 0;

  // Makes the proof. `quote` is the relayer's answer.
  virtual std::optional<PreparedShieldedPayment> CreatePayment(
      const std::string& to,
      const std::string& amount,
      const std::string& quote) = 0;
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_H_
