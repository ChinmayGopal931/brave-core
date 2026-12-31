/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/ui/webui/brave_wallet/wallet_shield_handler.h"

#include <string>
#include <utility>

#include "base/command_line.h"
#include "base/functional/bind.h"
#include "brave/browser/brave_wallet/brave_wallet_service_factory.h"
#include "brave/browser/brave_wallet/wallet_url_loader_factory.h"
#include "brave/components/brave_wallet/browser/brave_wallet_service.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_balance_manager.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_request_sender.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet_library.h"
#include "brave/components/brave_wallet/common/switches.h"
#include "brave/components/brave_wallet/common/wallet_shield.mojom.h"
#include "chrome/browser/profiles/profile.h"

namespace brave_wallet {

namespace {

// With Tor, the private balance has its own circuit. Otherwise servers could
// tell by the IP address which accounts belong to it.
constexpr char kIsolationKey[] = "privacy-pools";

}  // namespace

WalletShieldHandler::WalletShieldHandler(
    mojo::PendingReceiver<mojom::WalletShieldHandler> receiver,
    Profile* profile) {
  auto* wallet_service =
      BraveWalletServiceFactory::GetServiceForContext(profile);
  if (!wallet_service) {
    return;
  }

  auto url_loader_factory = WalletURLLoaderFactory::GetForProfile(profile);
  auto isolate_callback =
      base::BindRepeating(&WalletURLLoaderFactory::IsolateForAccount,
                          url_loader_factory, std::string(kIsolationKey));
  manager_ = std::make_unique<ShieldedBalanceManager>(
      *wallet_service->keyring_service(),
      std::make_unique<ShieldedRequestSender>(
          *wallet_service->network_manager(), std::move(url_loader_factory),
          std::move(isolate_callback)),
      base::BindRepeating(
          &LoadShieldedWallet,
          base::CommandLine::ForCurrentProcess()->GetSwitchValuePath(
              switches::kShieldLibraryDir)));
  manager_->Bind(std::move(receiver));
}

WalletShieldHandler::~WalletShieldHandler() = default;

}  // namespace brave_wallet
