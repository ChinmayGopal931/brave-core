/* Copyright (c) 2023 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/eth_allowance_manager.h"

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <utility>

#include "base/barrier_callback.h"
#include "base/check.h"
#include "base/containers/extend.h"
#include "base/containers/map_util.h"
#include "base/containers/span.h"
#include "base/containers/to_vector.h"
#include "base/functional/bind.h"
#include "base/no_destructor.h"
#include "base/strings/string_util.h"
#include "brave/components/brave_wallet/browser/blockchain_registry.h"
#include "brave/components/brave_wallet/browser/json_rpc_service.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/hash_utils.h"
#include "brave/components/brave_wallet/common/hex_utils.h"
#include "components/prefs/pref_service.h"
#include "components/prefs/scoped_user_pref_update.h"

namespace {
constexpr int kTopicElementsCountToCheck = 3;
constexpr char kLastBlockNumber[] = "last_block_number";
constexpr char kAllowanceFound[] = "allowances_found";
constexpr char kApproverAddress[] = "approver_address";
constexpr char kContractAddress[] = "contract_address";
constexpr char kSpenderAddress[] = "spender_address";
constexpr char kAmount[] = "amount";

constexpr char kAddress[] = "address";
constexpr char kTopics[] = "topics";
constexpr char kFromBlock[] = "fromBlock";
constexpr char kToBlock[] = "toBlock";
constexpr char kEarliestBlock[] = "earliest";

// Many nodes refuse to search for more contracts at once.
constexpr size_t kMaxContractsPerRequest = 1000;

// Most public nodes search at least this many blocks at once.
constexpr uint64_t kRecentBlocks = 2000;

constexpr char kApprovalTopicFunctionSignature[] =
    "Approval(address,address,uint256)";

// Returns vector of chain_ids supported by allowance discovering.
const std::vector<std::string>& GetChainIdsForAlowanceDiscovering() {
  static base::NoDestructor<std::vector<std::string>> supported_chain_ids(
      {brave_wallet::mojom::kMainnetChainId,
       brave_wallet::mojom::kPolygonMainnetChainId,
       brave_wallet::mojom::kAvalancheMainnetChainId,
       brave_wallet::mojom::kCeloMainnetChainId,
       brave_wallet::mojom::kArbitrumMainnetChainId,
       brave_wallet::mojom::kOptimismMainnetChainId,
       brave_wallet::mojom::kBaseMainnetChainId,
       brave_wallet::mojom::kBnbSmartChainMainnetChainId});
  return *supported_chain_ids;
}
std::string GetAllowanceMapKey(const std::string& contract_address,
                               const std::string& approver_addr,
                               const std::string& spender_address) {
  return base::JoinString({contract_address, approver_addr, spender_address},
                          "_");
}

// Returns the block after the last one that was searched, or 0.
brave_wallet::uint256_t GetFirstBlockToSearch(
    PrefService* prefs,
    const std::string& chain_id,
    const std::string& hex_account_address) {
  const auto& allowance_cache_dict =
      prefs->GetDict(brave_wallet::kBraveWalletEthAllowancesCache);

  const auto* last_block_number_ptr =
      allowance_cache_dict.FindStringByDottedPath(base::JoinString(
          {chain_id, kLastBlockNumber, hex_account_address}, "."));

  brave_wallet::uint256_t block_number{0};
  if (last_block_number_ptr && !last_block_number_ptr->empty() &&
      brave_wallet::HexValueToUint256(*last_block_number_ptr, &block_number)) {
    return block_number + 1;
  }
  return 0;
}

}  // namespace

namespace brave_wallet {
EthAllowanceManager::EthAllowanceTask::EthAllowanceTask(
    const int& taskid,
    const std::string& chain_id,
    const std::string& account_address,
    const uint256_t& latest_block_number)
    : task_id(taskid),
      account_address_(account_address),
      latest_block_number_(latest_block_number),
      chain_id_(chain_id) {}
EthAllowanceManager::EthAllowanceTask::~EthAllowanceTask() = default;
void EthAllowanceManager::EthAllowanceTask::SetResults(
    std::vector<mojom::AllowanceInfoPtr> alwns) {
  allowances_ = std::move(alwns);
  MarkComplete();
}
void EthAllowanceManager::EthAllowanceTask::MarkComplete() {
  is_completed_ = true;
}

EthAllowanceManager::EthAllowanceManager(JsonRpcService* json_rpc_service,
                                         KeyringService* keyring_service,
                                         PrefService* prefs)
    : json_rpc_service_(json_rpc_service),
      keyring_service_(keyring_service),
      prefs_(prefs) {}

EthAllowanceManager::~EthAllowanceManager() = default;

// Start of the allowance discovering operation.
void EthAllowanceManager::DiscoverEthAllowancesOnAllSupportedChains(
    ResultCallback callback) {
  if (!discover_eth_allowance_callbacks_.empty()) {
    discover_eth_allowance_callbacks_.push_back(std::move(callback));
    return;
  }
  discover_eth_allowance_callbacks_.push_back(std::move(callback));

  std::vector<std::string> account_addresses;
  for (const auto& account_info : keyring_service_->GetAllAccountInfos()) {
    if (account_info->account_id->coin == mojom::CoinType::ETH) {
      account_addresses.push_back(account_info->address);
    }
  }

  if (account_addresses.empty()) {
    OnDiscoverEthAllowancesCompleted({}, {});
    return;
  }

  allowance_discovery_tasks_.clear();
  incomplete_chain_ids_.clear();
  get_block_tasks_ = 0;

  auto token_list_map = BlockchainRegistry::GetInstance()->GetEthTokenListMap(
      GetChainIdsForAlowanceDiscovering());

  for (const auto& chain_id : GetChainIdsForAlowanceDiscovering()) {
    base::ListValue contract_addresses;
    for (const auto& token : token_list_map[chain_id]) {
      contract_addresses.Append(token->contract_address);
    }

    // The token list of the chain isn't loaded yet.
    if (contract_addresses.empty()) {
      incomplete_chain_ids_.insert(chain_id);
      continue;
    }
    auto internal_callback = base::BindOnce(
        &EthAllowanceManager::OnGetCurrentBlock, weak_ptr_factory_.GetWeakPtr(),
        chain_id, std::move(contract_addresses), account_addresses);
    get_block_tasks_++;
    json_rpc_service_->GetBlockNumber(chain_id, std::move(internal_callback));
  }

  // No chain had tokens to check, so nothing will call back.
  if (get_block_tasks_ == 0 && allowance_discovery_tasks_.empty()) {
    OnDiscoverEthAllowancesCompleted({}, base::ToVector(incomplete_chain_ids_));
  }
}

void EthAllowanceManager::OnGetCurrentBlock(
    const std::string& chain_id,
    base::ListValue contract_addresses,
    const std::vector<std::string>& account_addresses,
    uint256_t block_num,
    mojom::ProviderError error,
    const std::string& error_message) {
  if (error != mojom::ProviderError::kSuccess) {
    incomplete_chain_ids_.insert(chain_id);
    get_block_tasks_--;
    MaybeMergeAllResultsAndCallBack();
    return;
  }

  for (const auto& account_address : account_addresses) {
    std::string account_address_hex;
    if (!PadHexEncodedParameter(account_address, &account_address_hex)) {
      continue;
    }
    const int task_id(allowance_discovery_tasks_.size());
    allowance_discovery_tasks_.insert_or_assign(
        task_id, std::make_unique<EthAllowanceTask>(
                     task_id, chain_id, account_address_hex, block_num));
    std::vector<base::ListValue> address_filters;
    for (const auto& contract_address : contract_addresses) {
      if (address_filters.empty() ||
          address_filters.back().size() == kMaxContractsPerRequest) {
        address_filters.emplace_back();
      }
      address_filters.back().Append(contract_address.Clone());
    }

    RequestAllowances(
        task_id, GetFirstBlockToSearch(prefs_, chain_id, account_address_hex),
        std::move(address_filters), {});
  }
  get_block_tasks_--;
}

void EthAllowanceManager::RequestAllowances(
    int task_id,
    const uint256_t& from_block,
    std::vector<base::ListValue> address_filters,
    std::vector<Log> logs) {
  const auto& task = *allowance_discovery_tasks_.at(task_id);

  base::ListValue topics;
  topics.Append(ToHex(KeccakHash(
      base::byte_span_from_cstring(kApprovalTopicFunctionSignature))));
  topics.Append(task.account_address_);

  const auto barrier_callback = base::BarrierCallback<BatchResult>(
      address_filters.size(),
      base::BindOnce(&EthAllowanceManager::OnGetAllowances,
                     weak_ptr_factory_.GetWeakPtr(), task_id, std::move(logs)));
  for (auto& address_filter : address_filters) {
    auto result = base::BindOnce(
        [](base::ListValue addresses, const std::vector<Log>& logs,
           base::Value rawlogs, mojom::ProviderError error,
           const std::string& error_message) -> BatchResult {
          if (error != mojom::ProviderError::kSuccess) {
            return base::unexpected(std::move(addresses));
          }
          return logs;
        },
        address_filter.Clone());
    json_rpc_service_->EthGetLogs(
        task.chain_id_,
        base::DictValue()
            .Set(kAddress, std::move(address_filter))
            .Set(kTopics, topics.Clone())
            .Set(kFromBlock, from_block == 0 ? kEarliestBlock
                                             : Uint256ValueToHex(from_block))
            .Set(kToBlock, Uint256ValueToHex(task.latest_block_number_)),
        std::move(result).Then(barrier_callback));
  }
}

void EthAllowanceManager::Reset() {
  weak_ptr_factory_.InvalidateWeakPtrs();
  allowance_discovery_tasks_.clear();
  OnDiscoverEthAllowancesCompleted({}, {});
}

// Loads cached data from the preferences.
//
// Cached data, always must be loaded first as we loading retrieved from the
// logs "fresh" data.
void EthAllowanceManager::LoadCachedAllowances(
    const std::string& chain_id,
    const std::string& hex_account_address,
    std::map<std::string, mojom::AllowanceInfoPtr>& allowance_map) {
  const auto& allowance_cache_dict =
      prefs_->GetDict(kBraveWalletEthAllowancesCache);
  const auto* chain_cached_data = allowance_cache_dict.FindDict(chain_id);
  if (!chain_cached_data) {
    return;
  }

  const auto* cached_allowances_ptr =
      chain_cached_data->FindList(kAllowanceFound);
  if (!cached_allowances_ptr) {
    return;
  }

  const auto* block_number_section_ptr =
      chain_cached_data->FindDict(kLastBlockNumber);
  if (!block_number_section_ptr) {
    return;
  }

  for (const auto& ca_item : *cached_allowances_ptr) {
    const auto* ca_dict = ca_item.GetIfDict();
    if (!ca_dict) {
      continue;
    }
    const auto* approver_address = ca_dict->FindString(kApproverAddress);
    const auto* contract_address = ca_dict->FindString(kContractAddress);
    const auto* spender_address = ca_dict->FindString(kSpenderAddress);
    const auto* amount = ca_dict->FindString(kAmount);

    if (!approver_address || !contract_address || !spender_address || !amount) {
      continue;
    }

    if (!base::EqualsCaseInsensitiveASCII(*approver_address,
                                          hex_account_address)) {
      continue;
    }

    allowance_map.insert_or_assign(
        GetAllowanceMapKey(*contract_address, *approver_address,
                           *spender_address),
        mojom::AllowanceInfo::New(chain_id, *contract_address,
                                  *approver_address, *spender_address,
                                  *amount));
  }
}

// Processes each data portion retrieved from logs
void EthAllowanceManager::OnGetAllowances(int task_id,
                                          std::vector<Log> logs,
                                          std::vector<BatchResult> responses) {
  auto* task = base::FindPtrOrNull(allowance_discovery_tasks_, task_id);
  if (!task) {
    MaybeMergeAllResultsAndCallBack();
    return;
  }

  std::vector<base::ListValue> failed;
  for (auto& response : responses) {
    if (response.has_value()) {
      base::Extend(logs, std::move(*response));
    } else {
      failed.push_back(std::move(response.error()));
    }
  }
  const bool has_failed = !failed.empty();
  if (has_failed && !task->only_recent_blocks_) {
    const uint256_t from_block =
        task->latest_block_number_ > kRecentBlocks
            ? task->latest_block_number_ - kRecentBlocks + 1
            : 0;
    task->only_recent_blocks_ = true;
    task->is_incomplete_ =
        from_block >
        GetFirstBlockToSearch(prefs_, task->chain_id_, task->account_address_);
    RequestAllowances(task_id, from_block, std::move(failed), std::move(logs));
    return;
  }
  task->is_incomplete_ |= has_failed;

  std::sort(logs.begin(), logs.end(),
            [](const Log& first, const Log& second) -> bool {
              return std::tie(first.block_number, first.log_index) <
                     std::tie(second.block_number, second.log_index);
            });

  // Collection of the latest allowances per contract & spender & approver.
  std::map<std::string, mojom::AllowanceInfoPtr> allowance_map;
  // Put cached data into the map first if available.
  LoadCachedAllowances(task->chain_id_, task->account_address_, allowance_map);
  for (const auto& log_item : logs) {
    // Skip pending logs.
    if (log_item.block_number == 0) {
      continue;
    }

    if (log_item.topics.size() < kTopicElementsCountToCheck) {
      continue;
    }
    const auto current_map_key = GetAllowanceMapKey(
        log_item.address, log_item.topics[1], log_item.topics[2]);

    uint256_t parsed_amount{0};
    if (!HexValueToUint256(log_item.data, &parsed_amount)) {
      continue;
    }

    if (parsed_amount > 0) {
      // Replace if same key exists by the fresh allowance data.
      allowance_map.insert_or_assign(
          current_map_key,
          mojom::AllowanceInfo::New(task->chain_id_, log_item.address,
                                    log_item.topics[1], log_item.topics[2],
                                    log_item.data));
    } else if (allowance_map.contains(current_map_key)) {
      allowance_map.erase(current_map_key);
    }
  }
  std::vector<mojom::AllowanceInfoPtr> allowances_found;
  for (const auto& [allowance_map_key, allowance] : allowance_map) {
    allowances_found.push_back(allowance.Clone());
  }
  task->SetResults(std::move(allowances_found));
  MaybeMergeAllResultsAndCallBack();
}

bool EthAllowanceManager::IsAllTasksCompleted() const {
  DCHECK(!discover_eth_allowance_callbacks_.empty());

  return get_block_tasks_ == 0 &&
         std::ranges::all_of(allowance_discovery_tasks_, [](const auto& item) {
           return item.second->is_completed_;
         });
}

void EthAllowanceManager::MaybeMergeAllResultsAndCallBack() {
  if (!IsAllTasksCompleted()) {
    return;
  }
  std::vector<mojom::AllowanceInfoPtr> result;
  ScopedDictPrefUpdate allowance_cache_update(prefs_,
                                              kBraveWalletEthAllowancesCache);
  auto& allowance_cache = allowance_cache_update.Get();

  std::map<std::string, std::vector<std::unique_ptr<EthAllowanceTask>>>
      allowance_tasks_by_chain_ids;
  for (auto& [tid, allowance_task_info] : allowance_discovery_tasks_) {
    allowance_tasks_by_chain_ids[allowance_task_info->chain_id_].push_back(
        std::move(allowance_task_info));
  }

  for (const auto& [chain_id, allowance_task_infos] :
       allowance_tasks_by_chain_ids) {
    auto* chain_section = allowance_cache.EnsureDict(chain_id);
    auto* last_block_section = chain_section->EnsureDict(kLastBlockNumber);
    base::ListValue allw_list;
    for (const auto& allowance_task_info : allowance_task_infos) {
      // The next search starts from the same block if this one is incomplete.
      if (allowance_task_info->is_incomplete_) {
        incomplete_chain_ids_.insert(chain_id);
      } else {
        last_block_section->Set(
            allowance_task_info->account_address_,
            Uint256ValueToHex(allowance_task_info->latest_block_number_));
      }
      for (const auto& allowance : allowance_task_info->allowances_) {
        if (allowance.is_null()) {
          continue;
        }
        base::DictValue allw_dict_item;
        allw_dict_item.Set(kContractAddress, allowance->contract_address);
        allw_dict_item.Set(kApproverAddress, allowance->approver_address);
        allw_dict_item.Set(kSpenderAddress, allowance->spender_address);
        allw_dict_item.Set(kAmount, allowance->amount);
        allw_list.Append(std::move(allw_dict_item));
        result.push_back(allowance.Clone());
      }
    }
    chain_section->Set(kAllowanceFound, std::move(allw_list));
  }
  OnDiscoverEthAllowancesCompleted(result,
                                   base::ToVector(incomplete_chain_ids_));
}

void EthAllowanceManager::OnDiscoverEthAllowancesCompleted(
    const std::vector<mojom::AllowanceInfoPtr>& result,
    const std::vector<std::string>& incomplete_chain_ids) {
  for (auto& callback : discover_eth_allowance_callbacks_) {
    std::vector<mojom::AllowanceInfoPtr> results;
    for (const auto& allowance_info : result) {
      results.push_back(allowance_info.Clone());
    }
    std::move(callback).Run(std::move(results), incomplete_chain_ids);
  }
  discover_eth_allowance_callbacks_.clear();
}

}  // namespace brave_wallet
