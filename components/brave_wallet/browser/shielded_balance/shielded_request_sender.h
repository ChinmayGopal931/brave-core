/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_REQUEST_SENDER_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_REQUEST_SENDER_H_

#include <optional>
#include <string>

#include "base/functional/callback.h"
#include "base/memory/raw_ref.h"
#include "base/memory/scoped_refptr.h"

namespace network {
struct ResourceRequest;
class SharedURLLoaderFactory;
}  // namespace network

namespace brave_wallet {

class NetworkManager;
struct ShieldedRequest;

// Sends the requests of a `ShieldedWallet`.
class ShieldedRequestSender {
 public:
  using AnswerCallback =
      base::OnceCallback<void(std::optional<std::string> answer)>;
  // Makes a request use the Tor circuit of the private balance, if the wallet
  // uses Tor.
  using IsolateCallback =
      base::RepeatingCallback<void(network::ResourceRequest& request)>;

  ShieldedRequestSender(
      NetworkManager& network_manager,
      scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory,
      IsolateCallback isolate_callback);

  ShieldedRequestSender(const ShieldedRequestSender&) = delete;
  ShieldedRequestSender& operator=(const ShieldedRequestSender&) = delete;

  ~ShieldedRequestSender();

  // Runs `callback` later, without an answer if the request fails. The request
  // outlives this object, because a payment should also arrive if the user
  // closes the page.
  void Send(const ShieldedRequest& request, AnswerCallback callback);

 private:
  const raw_ref<NetworkManager> network_manager_;
  const scoped_refptr<network::SharedURLLoaderFactory> url_loader_factory_;
  const IsolateCallback isolate_callback_;
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_REQUEST_SENDER_H_
