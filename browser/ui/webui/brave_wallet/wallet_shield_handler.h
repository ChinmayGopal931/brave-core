/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_SHIELD_HANDLER_H_
#define BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_SHIELD_HANDLER_H_

#include <memory>

#include "brave/components/brave_wallet/common/wallet_shield.mojom-forward.h"
#include "mojo/public/cpp/bindings/pending_receiver.h"

class Profile;

namespace brave_wallet {

class ShieldedBalanceManager;

// Connects a page of the wallet with a `ShieldedBalanceManager` for `profile`.
class WalletShieldHandler {
 public:
  WalletShieldHandler(
      mojo::PendingReceiver<mojom::WalletShieldHandler> receiver,
      Profile* profile);

  WalletShieldHandler(const WalletShieldHandler&) = delete;
  WalletShieldHandler& operator=(const WalletShieldHandler&) = delete;

  ~WalletShieldHandler();

 private:
  std::unique_ptr<ShieldedBalanceManager> manager_;
};

}  // namespace brave_wallet

#endif  // BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_SHIELD_HANDLER_H_
