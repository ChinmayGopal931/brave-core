/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_STEALTH_WALLET_LIBRARY_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_STEALTH_WALLET_LIBRARY_H_

#include <array>
#include <cstdint>
#include <memory>
#include <optional>
#include <string>
#include <vector>

#include "base/files/file_path.h"
#include "base/scoped_native_library.h"
#include "base/values.h"

namespace brave_wallet {

struct StealthAccount {
  StealthAccount();
  ~StealthAccount();
  StealthAccount(const StealthAccount&) = delete;
  StealthAccount& operator=(const StealthAccount&) = delete;

  std::string address;
  std::array<uint8_t, 32> key;
};

using StealthAccounts = std::vector<std::unique_ptr<StealthAccount>>;

// Runs on a worker sequence. All network access stays in JsonRpcService.
class StealthWalletLibrary {
 public:
  StealthWalletLibrary(const base::FilePath& directory,
                       std::vector<uint8_t> secret);
  ~StealthWalletLibrary();
  StealthWalletLibrary(const StealthWalletLibrary&) = delete;
  StealthWalletLibrary& operator=(const StealthWalletLibrary&) = delete;

  // In hex, without the prefix of a network.
  std::optional<std::string> GetMetaAddress();
  std::optional<StealthAccounts> Scan(uint64_t chain_id,
                                      uint32_t from,
                                      uint32_t to,
                                      base::ListValue logs);

 private:
  base::ScopedNativeLibrary library_;
  std::vector<uint8_t> secret_;
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_STEALTH_WALLET_LIBRARY_H_
