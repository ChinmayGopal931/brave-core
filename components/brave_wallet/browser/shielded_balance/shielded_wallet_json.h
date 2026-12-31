/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_JSON_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_JSON_H_

#include <optional>
#include <string>
#include <vector>

#include "base/values.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"
#include "brave/components/brave_wallet/common/wallet_shield.mojom.h"

// The JSON that //brave/extras/private-usdc/include/shield.h describes.
namespace brave_wallet {

// Makes the list of answers that `shield_sync` takes. A server can send
// anything, so an answer that isn't JSON counts as missing.
std::string ToShieldedAnswersJson(const ShieldedWallet::Answers& answers);

std::optional<ShieldedRequest> ParseShieldedRequest(
    const base::DictValue& response);
std::optional<ShieldedWallet::Requests> ParseShieldedSyncRequests(
    const base::DictValue& response);
mojom::ShieldedBalancePtr ParseShieldedBalance(const base::DictValue& response);
std::vector<mojom::ShieldTransactionPtr> ParseShieldedDeposit(
    const base::DictValue& response);
mojom::ShieldTransactionPtr ParseShieldTransaction(
    const base::DictValue& response);
std::optional<PreparedShieldedPayment> ParseShieldedPayment(
    const base::DictValue& response);

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_WALLET_JSON_H_
