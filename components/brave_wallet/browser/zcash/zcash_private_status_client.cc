/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/zcash/zcash_private_status_client.h"

#include <optional>
#include <utility>
#include <vector>

#include "base/check.h"
#include "base/command_line.h"
#include "base/functional/bind.h"
#include "base/memory/weak_ptr.h"
#include "base/task/sequenced_task_runner.h"
#include "base/time/time.h"
#include "brave/components/brave_wallet/browser/zcash/zcash_rpc.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/switches.h"
#include "brave/components/services/brave_wallet/public/mojom/zcash_decoder.mojom.h"
#include "net/base/load_flags.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "third_party/abseil-cpp/absl/functional/overload.h"
#include "url/gurl.h"

namespace brave_wallet {

namespace {

constexpr char kServer[] = "https://wallet-pir.valargroup.dev";

// The server knows the last 4,096 blocks. The rest is a margin for the time
// until it answers.
constexpr uint32_t kCoveredBlocks = 4000;

// The server moves on to a new block while a lookup runs, or it knows a block
// some seconds before the wallet's own server does.
constexpr int kMaxAttempts = 4;
constexpr base::TimeDelta kRetryDelay = base::Seconds(8);

// An answer is only valid for 20 seconds.
constexpr base::TimeDelta kRequestTimeout = base::Seconds(20);

constexpr net::NetworkTrafficAnnotationTag kTrafficAnnotation =
    net::DefineNetworkTrafficAnnotation("brave_wallet_zcash_private_status", R"(
      semantics {
        sender: "Brave Wallet"
        description:
          "Finds out if a Zcash transaction of the user is mined. The question "
          "is encrypted, and the server answers it without being able to read "
          "it."
        trigger:
          "The user has sent a Zcash transaction that isn't confirmed yet."
        data: "The encrypted question."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: NO
        setting:
          "This feature is only on with --wallet-zcash-pir-library-dir."
        policy_exception_justification: "Not implemented."
      })");

}  // namespace

class ZCashPrivateStatusTask {
 public:
  using Status = ZCashPrivateStatusClient::Status;

  ZCashPrivateStatusTask(
      ZCashRpc& zcash_rpc,
      scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory,
      base::RepeatingCallback<base::SequenceBound<ZCashPirLookup>()>
          create_lookup_callback)
      : zcash_rpc_(zcash_rpc),
        url_loader_factory_(std::move(url_loader_factory)),
        create_lookup_callback_(std::move(create_lookup_callback)) {}

  ZCashPrivateStatusTask(const ZCashPrivateStatusTask&) = delete;
  ZCashPrivateStatusTask& operator=(const ZCashPrivateStatusTask&) = delete;

  ~ZCashPrivateStatusTask() = default;

  void Start(ZCashPrivateStatusClient::StatusCallback callback) {
    callback_ = std::move(callback);
    StartAttempt();
  }

 private:
  void StartAttempt() {
    ++attempts_;
    lookup_ = create_lookup_callback_.Run();
    Continue(std::nullopt);
  }

  void Continue(std::optional<std::string> answer) {
    lookup_.AsyncCall(&ZCashPirLookup::Next)
        .WithArgs(std::move(answer))
        .Then(base::BindOnce(&ZCashPrivateStatusTask::OnStep,
                             weak_ptr_factory_.GetWeakPtr()));
  }

  void OnStep(std::optional<ZCashPirLookup::Step> step) {
    if (!step) {
      OnAttemptFailed();
      return;
    }
    std::visit(
        absl::Overload{
            [&](ZCashPirLookup::Request& request) { Send(std::move(request)); },
            [&](const ZCashPirLookup::BlockHash& block) {
              zcash_rpc_->GetTreeState(
                  mojom::kZCashMainnet,
                  zcash::mojom::BlockID::New(block.height,
                                             std::vector<uint8_t>()),
                  base::BindOnce(&ZCashPrivateStatusTask::OnTreeState,
                                 weak_ptr_factory_.GetWeakPtr(), block.height));
            },
            [&](const ZCashPirLookup::Mined& mined) {
              std::move(callback_).Run(Status{.mined_height = mined.height,
                                              .searched_height = mined.height});
            },
            [&](const ZCashPirLookup::NotFound& not_found) {
              std::move(callback_).Run(
                  Status{.searched_height = not_found.height});
            }},
        *step);
  }

  void Send(ZCashPirLookup::Request request) {
    auto resource_request = std::make_unique<network::ResourceRequest>();
    resource_request->url = GURL(request.url);
    resource_request->method = request.body ? "POST" : "GET";
    resource_request->load_flags = net::LOAD_DO_NOT_SAVE_COOKIES |
                                   net::LOAD_BYPASS_CACHE |
                                   net::LOAD_DISABLE_CACHE;
    resource_request->credentials_mode = network::mojom::CredentialsMode::kOmit;
    url_loader_ = network::SimpleURLLoader::Create(std::move(resource_request),
                                                   kTrafficAnnotation);
    if (request.body) {
      url_loader_->AttachStringForUpload(*std::move(request.body),
                                         "application/octet-stream");
    }
    url_loader_->SetTimeoutDuration(kRequestTimeout);
    url_loader_->DownloadToString(
        url_loader_factory_.get(),
        base::BindOnce(&ZCashPrivateStatusTask::Continue,
                       weak_ptr_factory_.GetWeakPtr()),
        request.max_bytes);
  }

  void OnTreeState(
      uint32_t height,
      base::expected<zcash::mojom::TreeStatePtr, std::string> tree_state) {
    if (!tree_state.has_value() || !*tree_state ||
        (*tree_state)->height != height) {
      Continue(std::nullopt);
      return;
    }
    Continue(std::move((*tree_state)->hash));
  }

  void OnAttemptFailed() {
    lookup_.Reset();
    if (attempts_ == kMaxAttempts) {
      std::move(callback_).Run(
          base::unexpected("Failed to look up the transaction in private"));
      return;
    }
    base::SequencedTaskRunner::GetCurrentDefault()->PostDelayedTask(
        FROM_HERE,
        base::BindOnce(&ZCashPrivateStatusTask::StartAttempt,
                       weak_ptr_factory_.GetWeakPtr()),
        kRetryDelay);
  }

  const raw_ref<ZCashRpc> zcash_rpc_;
  const scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory_;
  const base::RepeatingCallback<base::SequenceBound<ZCashPirLookup>()>
      create_lookup_callback_;
  ZCashPrivateStatusClient::StatusCallback callback_;
  int attempts_ = 0;
  base::SequenceBound<ZCashPirLookup> lookup_;
  std::unique_ptr<network::SimpleURLLoader> url_loader_;
  base::WeakPtrFactory<ZCashPrivateStatusTask> weak_ptr_factory_{this};
};

ZCashPrivateStatusClient::ZCashPrivateStatusClient(
    ZCashRpc& zcash_rpc,
    scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory,
    CreateLookupCallback create_lookup_callback)
    : zcash_rpc_(zcash_rpc),
      url_loader_factory_(std::move(url_loader_factory)),
      create_lookup_callback_(std::move(create_lookup_callback)) {}

ZCashPrivateStatusClient::~ZCashPrivateStatusClient() = default;

// static
std::unique_ptr<ZCashPrivateStatusClient> ZCashPrivateStatusClient::MaybeCreate(
    ZCashRpc& zcash_rpc,
    scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory) {
  const auto dir = base::CommandLine::ForCurrentProcess()->GetSwitchValuePath(
      switches::kZCashPirLibraryDir);
  if (dir.empty()) {
    return nullptr;
  }
  return std::make_unique<ZCashPrivateStatusClient>(
      zcash_rpc, std::move(url_loader_factory),
      base::BindRepeating(&CreateZCashPirLookup, dir, std::string(kServer)));
}

// static
bool ZCashPrivateStatusClient::IsCovered(uint32_t earliest_height,
                                         uint32_t chain_tip) {
  return chain_tip < earliest_height ||
         chain_tip - earliest_height < kCoveredBlocks;
}

void ZCashPrivateStatusClient::GetStatus(const std::string& txid,
                                         uint32_t earliest_height,
                                         StatusCallback callback) {
  auto [it, inserted] = tasks_.insert(std::make_unique<ZCashPrivateStatusTask>(
      *zcash_rpc_, url_loader_factory_,
      base::BindRepeating(create_lookup_callback_, txid, earliest_height)));
  CHECK(inserted);
  auto* task = it->get();
  // The task is deleted with this client.
  task->Start(base::BindOnce(&ZCashPrivateStatusClient::OnTaskDone,
                             base::Unretained(this), task,
                             std::move(callback)));
}

void ZCashPrivateStatusClient::OnTaskDone(
    ZCashPrivateStatusTask* task,
    StatusCallback callback,
    base::expected<Status, std::string> status) {
  CHECK(tasks_.erase(task));
  std::move(callback).Run(std::move(status));
}

}  // namespace brave_wallet
