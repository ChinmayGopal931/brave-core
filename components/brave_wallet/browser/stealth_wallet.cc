/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/stealth_wallet.h"

#include <algorithm>
#include <limits>
#include <string_view>
#include <utility>

#include "base/containers/span.h"
#include "base/functional/bind.h"
#include "base/strings/strcat.h"
#include "base/task/thread_pool.h"
#include "base/values.h"
#include "brave/components/brave_wallet/browser/json_rpc_service.h"
#include "brave/components/brave_wallet/common/hash_utils.h"
#include "brave/components/brave_wallet/common/hex_utils.h"
#include "mojo/public/cpp/bindings/callback_helpers.h"

namespace brave_wallet {

// One of Kohaku's deployments.
struct StealthNetwork {
  const char* chain_id;
  uint64_t numeric_chain_id;
  // From EIP-3770. The ID has it, so that the sender knows the network.
  const char* short_name;
  uint32_t deployment_block;
};

namespace {

constexpr StealthNetwork kNetworks[] = {
    {mojom::kMainnetChainId, 1, "eth", mojom::kMainnetStealthAnnouncerBlock},
    {mojom::kSepoliaChainId, 11155111, "sep",
     mojom::kSepoliaStealthAnnouncerBlock},
};

// ERC-5564 scheme 3. The announcer has the same address on all networks.
constexpr char kAnnouncer[] = "0x55649E01B5Df198D18D95b5cc5051630cfD45564";
constexpr uint32_t kBlockWindow = 5'000;
constexpr char kAnnouncement[] =
    "Announcement(uint256,address,address,bytes,bytes)";
constexpr char kSchemeTopic[] =
    "0x0000000000000000000000000000000000000000000000000000000000000003";

const StealthNetwork* FindNetwork(std::string_view chain_id) {
  for (const auto& network : kNetworks) {
    if (network.chain_id == chain_id) {
      return &network;
    }
  }
  return nullptr;
}

}  // namespace

StealthWallet::StealthWallet(JsonRpcService& rpc,
                             const base::FilePath& directory,
                             std::vector<uint8_t> secret,
                             SaveAccount save_account)
    : rpc_(rpc),
      save_account_(std::move(save_account)),
      library_(base::ThreadPool::CreateSequencedTaskRunner({base::MayBlock()}),
               directory,
               std::move(secret)) {}

StealthWallet::~StealthWallet() = default;

void StealthWallet::GetMetaAddress(const std::string& chain_id,
                                   MetaCallback callback) {
  const auto* network = FindNetwork(chain_id);
  if (!network) {
    std::move(callback).Run(std::nullopt);
    return;
  }
  library_.AsyncCall(&StealthWalletLibrary::GetMetaAddress)
      .Then(base::BindOnce(&StealthWallet::OnMetaAddress,
                           weak_ptr_factory_.GetWeakPtr(), *network,
                           mojo::WrapCallbackWithDefaultInvokeIfNotRun(
                               std::move(callback), std::nullopt)));
}

void StealthWallet::OnMetaAddress(const StealthNetwork& network,
                                  MetaCallback callback,
                                  std::optional<std::string> address) {
  ready_ = address.has_value();
  if (address) {
    address = base::StrCat({"st:", network.short_name, ":", *address});
  }
  std::move(callback).Run(address);
}

void StealthWallet::Scan(const std::string& chain_id,
                         uint32_t through_block,
                         ScanCallback callback) {
  const auto* network = FindNetwork(chain_id);
  if (!network || !ready_ || pending_scan_ ||
      (through_block && through_block < network->deployment_block)) {
    std::move(callback).Run(nullptr);
    return;
  }
  pending_scan_ =
      mojo::WrapCallbackWithDefaultInvokeIfNotRun(std::move(callback), nullptr);
  rpc_->GetBlockNumber(chain_id, base::BindOnce(&StealthWallet::OnLatestBlock,
                                                weak_ptr_factory_.GetWeakPtr(),
                                                *network, through_block));
}

void StealthWallet::OnLatestBlock(const StealthNetwork& network,
                                  uint32_t through_block,
                                  uint256_t latest,
                                  mojom::ProviderError error,
                                  const std::string& message) {
  if (error != mojom::ProviderError::kSuccess ||
      latest < network.deployment_block ||
      latest > std::numeric_limits<uint32_t>::max() || through_block > latest) {
    std::move(pending_scan_).Run(nullptr);
    return;
  }
  const uint32_t to =
      through_block ? through_block : static_cast<uint32_t>(latest);
  const uint32_t from =
      std::max(network.deployment_block, to - kBlockWindow + 1);

  // Never supply a recipient, a viewing key or the user's ID to the provider.
  base::ListValue topics;
  topics.Append(ToHex(KeccakHash(base::byte_span_from_cstring(kAnnouncement))));
  topics.Append(kSchemeTopic);
  rpc_->EthGetLogs(
      network.chain_id,
      base::DictValue()
          .Set("address", kAnnouncer)
          .Set("topics", std::move(topics))
          .Set("fromBlock", Uint256ValueToHex(from))
          .Set("toBlock", Uint256ValueToHex(to)),
      base::BindOnce(&StealthWallet::OnLogs, weak_ptr_factory_.GetWeakPtr(),
                     network, from, to));
}

void StealthWallet::OnLogs(const StealthNetwork& network,
                           uint32_t from,
                           uint32_t to,
                           const std::vector<Log>& logs,
                           base::Value response,
                           mojom::ProviderError error,
                           const std::string& message) {
  auto* result =
      response.is_dict() ? response.GetDict().FindList("result") : nullptr;
  if (error != mojom::ProviderError::kSuccess || !result ||
      result->size() > 1024) {
    std::move(pending_scan_).Run(nullptr);
    return;
  }
  library_.AsyncCall(&StealthWalletLibrary::Scan)
      .WithArgs(network.numeric_chain_id, from, to, std::move(*result))
      .Then(base::BindOnce(&StealthWallet::OnMatches,
                           weak_ptr_factory_.GetWeakPtr(), from, to));
}

void StealthWallet::OnMatches(uint32_t from,
                              uint32_t to,
                              std::optional<StealthAccounts> matches) {
  if (!matches) {
    std::move(pending_scan_).Run(nullptr);
    return;
  }
  auto scan = mojom::StealthScan::New();
  scan->from_block = from;
  scan->to_block = to;
  for (const auto& account : *matches) {
    if (!save_account_.Run(*account)) {
      std::move(pending_scan_).Run(nullptr);
      return;
    }
    scan->addresses.push_back(account->address);
  }
  std::move(pending_scan_).Run(std::move(scan));
}

}  // namespace brave_wallet
