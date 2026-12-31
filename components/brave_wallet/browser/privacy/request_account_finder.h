/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_REQUEST_ACCOUNT_FINDER_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_REQUEST_ACCOUNT_FINDER_H_

#include <set>
#include <string>
#include <vector>

#include "base/time/time.h"

namespace network {
struct ResourceRequest;
}  // namespace network

namespace brave_wallet {

class KeyringService;

// Finds the accounts whose address is in a request. A request can be about an
// account without that, for example if it sends a signed transaction.
class RequestAccountFinder {
 public:
  RequestAccountFinder();

  RequestAccountFinder(const RequestAccountFinder&) = delete;
  RequestAccountFinder& operator=(const RequestAccountFinder&) = delete;

  ~RequestAccountFinder();

  // Returns the unique keys of the accounts.
  std::set<std::string> FindAccounts(const network::ResourceRequest& request,
                                     KeyringService& keyring_service);

 private:
  struct AccountAddress;

  void UpdateAddresses(KeyringService& keyring_service);

  std::vector<AccountAddress> addresses_;
  // When and in which state of the wallet the addresses were collected.
  base::TimeTicks update_time_;
  std::vector<std::string> account_unique_keys_;
  bool was_locked_ = false;
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_REQUEST_ACCOUNT_FINDER_H_
