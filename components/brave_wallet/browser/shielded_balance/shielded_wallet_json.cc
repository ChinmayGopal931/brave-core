/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet_json.h"

#include <cstdint>
#include <string_view>
#include <utility>

#include "base/json/json_reader.h"
#include "base/numerics/safe_conversions.h"
#include "base/strings/strcat.h"
#include "base/strings/string_util.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet_responses.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/hex_utils.h"
#include "net/http/http_util.h"

namespace brave_wallet {

namespace {

// How the library calls the user's Ethereum node.
constexpr std::string_view kNodeUrl = "node";

// How it gets a missing answer.
constexpr std::string_view kNoAnswer = "null";

// Whether `answer` can be written into a list without a change to the number of
// its items.
bool IsListItem(std::string_view answer) {
  const auto list = base::JSONReader::ReadList(base::StrCat({"[", answer, "]"}),
                                               base::JSON_PARSE_RFC);
  return list && list->size() == 1;
}

std::optional<ShieldedRequest> ToShieldedRequest(
    shielded_wallet_responses::Request response) {
  ShieldedRequest request;
  request.method = shielded_wallet_responses::ToString(response.method);
  if (response.url == kNodeUrl) {
    request.chain_id =
        std::move(response.chain_id).value_or(mojom::kMainnetChainId);
  } else {
    request.url = GURL(response.url);
    if (!request.url->is_valid()) {
      return std::nullopt;
    }
  }
  for (const auto [name, value] : response.headers.additional_properties) {
    if (!value.is_string() || !net::HttpUtil::IsValidHeaderName(name) ||
        !net::HttpUtil::IsValidHeaderValue(value.GetString())) {
      return std::nullopt;
    }
    request.headers[name] = value.GetString();
  }
  request.body = std::move(response.body);
  return request;
}

// Returns null if the data isn't valid.
mojom::ShieldTransactionPtr ToShieldTransaction(
    shielded_wallet_responses::Transaction response) {
  auto data = PrefixedHexStringToBytes(response.data);
  return data ? mojom::ShieldTransaction::New(std::move(response.to),
                                              *std::move(data))
              : nullptr;
}

}  // namespace

std::string ToShieldedAnswersJson(const ShieldedWallet::Answers& answers) {
  // The answers stay text, because a `base::Value` would change large numbers.
  std::vector<std::string_view> items;
  items.reserve(answers.size());
  for (const auto& answer : answers) {
    items.push_back(answer && IsListItem(*answer) ? *answer : kNoAnswer);
  }
  return base::StrCat({"[", base::JoinString(items, ","), "]"});
}

std::optional<ShieldedRequest> ParseShieldedRequest(
    const base::DictValue& response) {
  auto request = shielded_wallet_responses::Request::FromValue(response);
  if (!request) {
    return std::nullopt;
  }
  return ToShieldedRequest(*std::move(request));
}

std::optional<ShieldedWallet::Requests> ParseShieldedSyncRequests(
    const base::DictValue& response) {
  auto sync = shielded_wallet_responses::SyncResponse::FromValue(response);
  if (!sync) {
    return std::nullopt;
  }

  ShieldedWallet::Requests requests;
  requests.reserve(sync->requests.size());
  for (auto& item : sync->requests) {
    auto request = ToShieldedRequest(std::move(item));
    if (!request) {
      return std::nullopt;
    }
    requests.push_back(*std::move(request));
  }
  return requests;
}

mojom::ShieldedBalancePtr ParseShieldedBalance(
    const base::DictValue& response) {
  auto parsed = shielded_wallet_responses::BalanceResponse::FromValue(response);
  if (!parsed ||
      !parsed->deposits_match_chain.value_or(parsed->lists_match_chain) ||
      !base::IsValueInRangeForNumericType<uint32_t>(parsed->deposit_fee_bps)) {
    return nullptr;
  }

  auto balance = mojom::ShieldedBalance::New();
  balance->chain_id =
      std::move(parsed->chain_id).value_or(mojom::kMainnetChainId);
  if (parsed->lists_match_chain) {
    balance->totals = mojom::ShieldedTotals::New(std::move(parsed->ready),
                                                 std::move(parsed->waiting));
  }
  balance->minimum_deposit = std::move(parsed->minimum_deposit);
  balance->deposit_fee_bps = parsed->deposit_fee_bps;
  for (auto& note : parsed->notes) {
    if (!base::IsValueInRangeForNumericType<uint32_t>(note.deposit)) {
      return nullptr;
    }
    balance->notes.push_back(mojom::ShieldedNote::New(
        std::move(note.value), parsed->lists_match_chain && note.approved,
        note.deposit, std::move(note.depositor)));
  }
  return balance;
}

std::vector<mojom::ShieldTransactionPtr> ParseShieldedDeposit(
    const base::DictValue& response) {
  auto deposit =
      shielded_wallet_responses::DepositResponse::FromValue(response);
  if (!deposit) {
    return {};
  }

  std::vector<mojom::ShieldTransactionPtr> transactions;
  for (auto& item : deposit->transactions) {
    auto transaction = ToShieldTransaction(std::move(item));
    if (!transaction) {
      return {};
    }
    transactions.push_back(std::move(transaction));
  }
  return transactions;
}

mojom::ShieldTransactionPtr ParseShieldTransaction(
    const base::DictValue& response) {
  auto transaction =
      shielded_wallet_responses::Transaction::FromValue(response);
  return transaction ? ToShieldTransaction(*std::move(transaction)) : nullptr;
}

std::optional<PreparedShieldedPayment> ParseShieldedPayment(
    const base::DictValue& response) {
  auto withdrawal =
      shielded_wallet_responses::WithdrawResponse::FromValue(response);
  if (!withdrawal) {
    return std::nullopt;
  }
  auto request = ToShieldedRequest(std::move(withdrawal->request));
  if (!request) {
    return std::nullopt;
  }

  PreparedShieldedPayment prepared;
  prepared.payment = mojom::ShieldedPayment::New(
      std::move(withdrawal->receives), std::move(withdrawal->fee));
  prepared.request = *std::move(request);
  return prepared;
}

}  // namespace brave_wallet
