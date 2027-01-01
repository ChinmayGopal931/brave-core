/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_IP_ADDRESS_REQUEST_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_IP_ADDRESS_REQUEST_H_

#include <optional>
#include <string>

#include "base/functional/callback_forward.h"

namespace net {
class IsolationInfo;
}  // namespace net

namespace network {
class SharedURLLoaderFactory;
}  // namespace network

namespace brave_wallet {

// Asks a server for the IP address from which it gets requests with
// `isolation_info`, which can be empty. The answer is null if this fails.
void RequestIpAddress(
    network::SharedURLLoaderFactory& url_loader_factory,
    const net::IsolationInfo& isolation_info,
    base::OnceCallback<void(const std::optional<std::string>& ip_address)>
        callback);

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_PRIVACY_IP_ADDRESS_REQUEST_H_
