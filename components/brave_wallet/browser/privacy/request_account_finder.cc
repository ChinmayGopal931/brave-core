/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/privacy/request_account_finder.h"

#include <algorithm>
#include <array>
#include <string_view>
#include <utility>

#include "base/containers/to_vector.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/string_util.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "crypto/hash.h"
#include "services/network/public/cpp/data_element.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/resource_request_body.h"

namespace brave_wallet {

namespace {

// Deriving the addresses of an account takes a few milliseconds.
constexpr base::TimeDelta kAddressesLifetime = base::Seconds(10);

constexpr auto kTransactionRequests = std::to_array<std::string_view>({
    // Bitcoin and Cardano
    "/tx",
    // Ethereum
    "eth_getTransactionByHash",
    "eth_getTransactionReceipt",
    "eth_sendRawTransaction",
    // Filecoin
    "MpoolPush",
    "StateSearchMsgLimited",
    // Polkadot
    "author_submitExtrinsic",
    // Solana
    "getFeeForMessage",
    "getSignatureStatuses",
    "getTokenAccountBalance",
    "sendTransaction",
    "simulateTransaction",
    // Zcash
    "/GetTransaction",
    "/SendTransaction",
});

// Returns the addresses of `account` as they are written in requests.
std::vector<std::string> GetAddresses(const mojom::AccountInfo& account,
                                      KeyringService& keyring_service) {
  std::vector<std::string> addresses;
  switch (account.account_id->coin) {
    case mojom::CoinType::BTC:
      if (auto btc_addresses =
              keyring_service.GetBitcoinAddresses(account.account_id)) {
        for (const auto& address : *btc_addresses) {
          addresses.push_back(address->address_string);
        }
      }
      break;
    case mojom::CoinType::ZEC:
      if (auto zec_addresses =
              keyring_service.GetZCashAddresses(account.account_id)) {
        for (const auto& address : *zec_addresses) {
          addresses.push_back(address->address_string);
        }
      }
      // GetZCashAddresses() leaves out the addresses that are used next.
      if (auto info = keyring_service.GetZCashAccountInfo(account.account_id)) {
        addresses.push_back(
            info->next_transparent_receive_address->address_string);
        addresses.push_back(
            info->next_transparent_change_address->address_string);
      }
      break;
    case mojom::CoinType::ADA:
      if (auto ada_addresses =
              keyring_service.GetCardanoAddresses(account.account_id)) {
        for (const auto& address : *ada_addresses) {
          addresses.push_back(address->address_string);
        }
      }
      break;
    case mojom::CoinType::DOT:
      if (auto public_key =
              keyring_service.GetPolkadotPubKey(account.account_id)) {
        addresses.push_back(
            base::StrCat({"0x", base::HexEncodeLower(*public_key)}));
      }
      break;
    default:
      addresses.push_back(account.address);
      break;
  }
  return addresses;
}

// Returns the URL and the body of `request`.
std::string GetText(const network::ResourceRequest& request) {
  std::string text = request.url.spec();
  if (request.request_body) {
    for (const auto& element : *request.request_body->elements()) {
      if (element.type() == network::DataElement::Tag::kBytes) {
        base::StrAppend(
            &text,
            {" ", element.As<network::DataElementBytes>().AsStringView()});
      }
    }
  }
  return text;
}

}  // namespace

std::optional<std::string> GetTransactionKey(
    const network::ResourceRequest& request) {
  const std::string text = GetText(request);
  const bool is_found = std::ranges::any_of(
      kTransactionRequests,
      [&](std::string_view name) { return text.contains(name); });
  if (!is_found) {
    return std::nullopt;
  }
  return base::HexEncode(crypto::hash::Sha256(text));
}

struct RequestAccountFinder::AccountAddress {
  std::string account_unique_key;
  // Lower case and without prefix if `is_hex`, because requests hold hex
  // addresses with or without prefix, in any case.
  std::string text;
  bool is_hex = false;
};

RequestAccountFinder::RequestAccountFinder() = default;

RequestAccountFinder::~RequestAccountFinder() = default;

std::set<std::string> RequestAccountFinder::FindAccounts(
    const network::ResourceRequest& request,
    KeyringService& keyring_service) {
  UpdateAddresses(keyring_service);

  const std::string text = GetText(request);
  const std::string lower_case_text = base::ToLowerASCII(text);
  std::set<std::string> accounts;
  for (const auto& address : addresses_) {
    if ((address.is_hex ? lower_case_text : text).contains(address.text)) {
      accounts.insert(address.account_unique_key);
    }
  }
  return accounts;
}

void RequestAccountFinder::UpdateAddresses(KeyringService& keyring_service) {
  const auto& accounts = keyring_service.GetAllAccountInfos();
  auto account_unique_keys = base::ToVector(accounts, [](const auto& account) {
    return account->account_id->unique_key;
  });
  const bool is_locked = keyring_service.IsLockedSync();
  const auto now = base::TimeTicks::Now();
  // The addresses of some coins can only be derived in an unlocked wallet.
  const bool is_up_to_date =
      is_locked || (!was_locked_ && now - update_time_ < kAddressesLifetime);
  if (is_up_to_date && account_unique_keys == account_unique_keys_) {
    return;
  }
  update_time_ = now;
  account_unique_keys_ = std::move(account_unique_keys);
  was_locked_ = is_locked;

  addresses_.clear();
  for (const auto& account : accounts) {
    const std::string& unique_key = account->account_id->unique_key;
    for (auto& address : GetAddresses(*account, keyring_service)) {
      if (address.empty()) {
        continue;
      }
      if (auto hex = base::RemovePrefix(address, "0x")) {
        addresses_.push_back(
            {unique_key, base::ToLowerASCII(*hex), /*is_hex=*/true});
      } else {
        addresses_.push_back({unique_key, std::move(address)});
      }
    }
  }
}

}  // namespace brave_wallet
