/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_request_sender.h"

#include <memory>
#include <utility>

#include "base/functional/bind.h"
#include "base/task/sequenced_task_runner.h"
#include "base/time/time.h"
#include "brave/components/brave_wallet/browser/json_rpc_requests_helper.h"
#include "brave/components/brave_wallet/browser/network_manager.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "net/base/load_flags.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "services/network/public/mojom/fetch_api.mojom.h"
#include "url/gurl.h"

namespace brave_wallet {

namespace {

constexpr base::TimeDelta kRequestTimeout = base::Seconds(60);

constexpr net::NetworkTrafficAnnotationTag kTrafficAnnotation =
    net::DefineNetworkTrafficAnnotation("brave_wallet_privacy_pools", R"(
      semantics {
        sender: "Brave Wallet"
        description:
          "Finds the user's private balance in Privacy Pools and pays from it. "
          "Asks the user's Ethereum node, a server that lists the deposits of "
          "the pool and, for a payment, a relayer that sends it."
        trigger:
          "The user opens a page of Brave Wallet that shows the private "
          "balance, or makes a payment from it."
        data:
          "The pool and the blocks to look up. For a payment: its receiver, "
          "its amount and a proof that doesn't tell who pays."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: NO
        setting:
          "This feature is only on with --wallet-shield-library-dir. You can "
          "disable it on chrome://flags."
        policy_exception_justification: "Not implemented."
      })");

}  // namespace

ShieldedRequestSender::ShieldedRequestSender(
    NetworkManager& network_manager,
    scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory,
    IsolateCallback isolate_callback)
    : network_manager_(network_manager),
      url_loader_factory_(std::move(url_loader_factory)),
      isolate_callback_(std::move(isolate_callback)) {}

ShieldedRequestSender::~ShieldedRequestSender() = default;

void ShieldedRequestSender::Send(const ShieldedRequest& request,
                                 AnswerCallback callback) {
  const GURL url = request.url
                       ? *request.url
                       : network_manager_->GetNetworkURL(mojom::kMainnetChainId,
                                                         mojom::CoinType::ETH);
  if (!url.is_valid()) {
    base::SequencedTaskRunner::GetCurrentDefault()->PostTask(
        FROM_HERE, base::BindOnce(std::move(callback), std::nullopt));
    return;
  }

  auto resource_request = std::make_unique<network::ResourceRequest>();
  resource_request->url = url;
  resource_request->method = request.method;
  resource_request->load_flags = net::LOAD_DO_NOT_SAVE_COOKIES |
                                 net::LOAD_BYPASS_CACHE |
                                 net::LOAD_DISABLE_CACHE;
  resource_request->credentials_mode = network::mojom::CredentialsMode::kOmit;
  for (const auto& [name, value] : request.headers) {
    resource_request->headers.SetHeader(name, value);
  }
  if (!request.url && request.body) {
    for (const auto& [name, value] :
         MakeCommonJsonRpcHeaders(*request.body, url)) {
      resource_request->headers.SetHeader(name, value);
    }
  }
  isolate_callback_.Run(*resource_request);

  auto loader = network::SimpleURLLoader::Create(std::move(resource_request),
                                                 kTrafficAnnotation);
  if (request.body) {
    loader->AttachStringForUpload(*request.body);
  }
  loader->SetTimeoutDuration(kRequestTimeout);
  auto* loader_ptr = loader.get();
  loader_ptr->DownloadToString(
      url_loader_factory_.get(),
      base::BindOnce(
          [](std::unique_ptr<network::SimpleURLLoader> loader,
             AnswerCallback callback, std::optional<std::string> body) {
            std::move(callback).Run(std::move(body));
          },
          std::move(loader), std::move(callback)),
      network::SimpleURLLoader::kMaxBoundedStringDownloadSize);
}

}  // namespace brave_wallet
