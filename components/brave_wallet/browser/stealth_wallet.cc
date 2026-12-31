/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/stealth_wallet.h"

#include <algorithm>
#include <limits>
#include <utility>

#include "base/containers/span.h"
#include "base/functional/bind.h"
#include "base/task/thread_pool.h"
#include "base/values.h"
#include "brave/components/brave_wallet/browser/json_rpc_service.h"
#include "brave/components/brave_wallet/common/hash_utils.h"
#include "brave/components/brave_wallet/common/hex_utils.h"
#include "mojo/public/cpp/bindings/callback_helpers.h"

namespace brave_wallet {

namespace {

// Kohaku's Deployment::ETHEREUM and ERC-5564 scheme 3.
constexpr char kAnnouncer[] = "0x55649E01B5Df198D18D95b5cc5051630cfD45564";
constexpr uint32_t kDeploymentBlock = mojom::kStealthAnnouncerBlock;
constexpr uint32_t kBlockWindow = 5'000;
constexpr char kAnnouncement[] =
    "Announcement(uint256,address,address,bytes,bytes)";
constexpr char kSchemeTopic[] =
    "0x0000000000000000000000000000000000000000000000000000000000000003";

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

void StealthWallet::GetMetaAddress(MetaCallback callback) {
  library_.AsyncCall(&StealthWalletLibrary::GetMetaAddress)
      .Then(base::BindOnce(&StealthWallet::OnMetaAddress,
                           weak_ptr_factory_.GetWeakPtr(),
                           mojo::WrapCallbackWithDefaultInvokeIfNotRun(
                               std::move(callback), std::nullopt)));
}

void StealthWallet::OnMetaAddress(MetaCallback callback,
                                  std::optional<std::string> address) {
  ready_ = address.has_value();
  std::move(callback).Run(address);
}

void StealthWallet::Scan(uint32_t through_block, ScanCallback callback) {
  if (!ready_ || pending_scan_ ||
      (through_block && through_block < kDeploymentBlock)) {
    std::move(callback).Run(nullptr);
    return;
  }
  pending_scan_ =
      mojo::WrapCallbackWithDefaultInvokeIfNotRun(std::move(callback), nullptr);
  rpc_->GetBlockNumber(
      mojom::kMainnetChainId,
      base::BindOnce(&StealthWallet::OnLatestBlock,
                     weak_ptr_factory_.GetWeakPtr(), through_block));
}

void StealthWallet::OnLatestBlock(uint32_t through_block,
                                  uint256_t latest,
                                  mojom::ProviderError error,
                                  const std::string& message) {
  if (error != mojom::ProviderError::kSuccess || latest < kDeploymentBlock ||
      latest > std::numeric_limits<uint32_t>::max() || through_block > latest) {
    std::move(pending_scan_).Run(nullptr);
    return;
  }
  const uint32_t to =
      through_block ? through_block : static_cast<uint32_t>(latest);
  const uint32_t from = std::max(kDeploymentBlock, to - kBlockWindow + 1);

  // Never supply a recipient, a viewing key or the user's ID to the provider.
  base::ListValue topics;
  topics.Append(ToHex(KeccakHash(base::byte_span_from_cstring(kAnnouncement))));
  topics.Append(kSchemeTopic);
  rpc_->EthGetLogs(mojom::kMainnetChainId,
                   base::DictValue()
                       .Set("address", kAnnouncer)
                       .Set("topics", std::move(topics))
                       .Set("fromBlock", Uint256ValueToHex(from))
                       .Set("toBlock", Uint256ValueToHex(to)),
                   base::BindOnce(&StealthWallet::OnLogs,
                                  weak_ptr_factory_.GetWeakPtr(), from, to));
}

void StealthWallet::OnLogs(uint32_t from,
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
      .WithArgs(from, to, std::move(*result))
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
