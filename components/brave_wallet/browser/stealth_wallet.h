/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_STEALTH_WALLET_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_STEALTH_WALLET_H_

#include <cstdint>
#include <optional>
#include <string>
#include <vector>

#include "base/functional/callback.h"
#include "base/memory/raw_ref.h"
#include "base/memory/weak_ptr.h"
#include "base/threading/sequence_bound.h"
#include "brave/components/brave_wallet/browser/stealth_wallet_library.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/brave_wallet_types.h"

namespace brave_wallet {

class JsonRpcService;
struct StealthNetwork;

// One unlocked wallet. Destroying it cancels pending scans before they can
// add accounts to a different wallet.
class StealthWallet {
 public:
  using SaveAccount = base::RepeatingCallback<bool(const StealthAccount&)>;
  using MetaCallback = mojom::KeyringService::GetStealthMetaAddressCallback;
  using ScanCallback = mojom::KeyringService::ScanStealthPaymentsCallback;

  StealthWallet(JsonRpcService& rpc,
                const base::FilePath& directory,
                std::vector<uint8_t> secret,
                SaveAccount save_account);
  ~StealthWallet();
  StealthWallet(const StealthWallet&) = delete;
  StealthWallet& operator=(const StealthWallet&) = delete;

  void GetMetaAddress(const std::string& chain_id, MetaCallback callback);
  void Scan(const std::string& chain_id,
            uint32_t through_block,
            ScanCallback callback);

 private:
  void OnMetaAddress(const StealthNetwork& network,
                     MetaCallback callback,
                     std::optional<std::string> address);
  void OnLatestBlock(const StealthNetwork& network,
                     uint32_t through_block,
                     uint256_t latest,
                     mojom::ProviderError error,
                     const std::string& message);
  void OnLogs(const StealthNetwork& network,
              uint32_t from,
              uint32_t to,
              const std::vector<Log>& logs,
              base::Value response,
              mojom::ProviderError error,
              const std::string& message);
  void OnMatches(uint32_t from,
                 uint32_t to,
                 std::optional<StealthAccounts> matches);

  const raw_ref<JsonRpcService> rpc_;
  const SaveAccount save_account_;
  base::SequenceBound<StealthWalletLibrary> library_;
  bool ready_ = false;
  ScanCallback pending_scan_;
  base::WeakPtrFactory<StealthWallet> weak_ptr_factory_{this};
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_STEALTH_WALLET_H_
