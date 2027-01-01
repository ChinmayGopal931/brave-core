/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/privacy/ip_address_request.h"

#include <cstddef>
#include <memory>
#include <utility>

#include "base/functional/bind.h"
#include "base/functional/callback.h"
#include "base/json/json_reader.h"
#include "base/time/time.h"
#include "net/base/ip_address.h"
#include "net/base/isolation_info.h"
#include "net/base/load_flags.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "services/network/public/mojom/fetch_api.mojom.h"
#include "url/gurl.h"

namespace brave_wallet {

namespace {

// Answers with the IP address of the sender: {"IsTor":true,"IP":"192.0.2.1"}
constexpr char kIpAddressUrl[] = "https://check.torproject.org/api/ip";
constexpr char kIpAddressKey[] = "IP";
constexpr size_t kMaxResponseSize = 1024;
constexpr base::TimeDelta kTimeout = base::Seconds(60);

constexpr net::NetworkTrafficAnnotationTag kTrafficAnnotation =
    net::DefineNetworkTrafficAnnotation("brave_wallet_ip_address", R"(
      semantics {
        sender: "Brave Wallet"
        description:
          "Asks check.torproject.org for the IP address that a request comes "
          "from. The Privacy page of Brave Wallet shows it, so that users see "
          "what the servers of the wallet can learn about them."
        trigger:
          "The user clicks on the button of the Privacy page that shows their "
          "IP address. While the wallet uses Tor, the page asks for the "
          "address of every account when it is open."
        data: "None."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: NO
        setting: "This feature can't be disabled in settings."
        policy_exception_justification: "Not implemented."
      })");

std::optional<std::string> ParseResponse(const std::string& body) {
  const auto response = base::JSONReader::ReadDict(body, base::JSON_PARSE_RFC);
  const auto text = response ? response->FindStr(kIpAddressKey) : std::nullopt;
  if (!text) {
    return std::nullopt;
  }
  const auto ip_address = net::IPAddress::FromIPLiteral(*text);
  if (!ip_address) {
    return std::nullopt;
  }
  return ip_address->ToString();
}

}  // namespace

void RequestIpAddress(
    network::SharedURLLoaderFactory& url_loader_factory,
    const net::IsolationInfo& isolation_info,
    base::OnceCallback<void(const std::optional<std::string>& ip_address)>
        callback) {
  auto request = std::make_unique<network::ResourceRequest>();
  request->url = GURL(kIpAddressUrl);
  request->load_flags = net::LOAD_DO_NOT_SAVE_COOKIES | net::LOAD_BYPASS_CACHE |
                        net::LOAD_DISABLE_CACHE;
  request->credentials_mode = network::mojom::CredentialsMode::kOmit;
  request->trusted_params.emplace();
  request->trusted_params->isolation_info = isolation_info;

  auto loader =
      network::SimpleURLLoader::Create(std::move(request), kTrafficAnnotation);
  loader->SetTimeoutDuration(kTimeout);
  auto* loader_ptr = loader.get();
  loader_ptr->DownloadToString(
      &url_loader_factory,
      base::BindOnce(
          [](std::unique_ptr<network::SimpleURLLoader> loader,
             std::optional<std::string> body) {
            return body ? ParseResponse(*body) : std::nullopt;
          },
          std::move(loader))
          .Then(std::move(callback)),
      kMaxResponseSize);
}

}  // namespace brave_wallet
