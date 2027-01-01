/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_PRIVACY_HANDLER_H_
#define BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_PRIVACY_HANDLER_H_

#include <cstdint>
#include <optional>
#include <string>

#include "base/memory/raw_ptr.h"
#include "base/scoped_observation.h"
#include "brave/components/brave_wallet/common/wallet_privacy.mojom.h"
#include "brave/components/tor/buildflags/buildflags.h"
#include "brave/components/tor/tor_launcher_observer.h"
#include "components/prefs/pref_change_registrar.h"
#include "mojo/public/cpp/bindings/pending_receiver.h"
#include "mojo/public/cpp/bindings/pending_remote.h"
#include "mojo/public/cpp/bindings/receiver.h"
#include "mojo/public/cpp/bindings/remote_set.h"

class Profile;

#if BUILDFLAG(ENABLE_TOR)
class TorLauncherFactory;
#endif

namespace brave_wallet {

// Tells the wallet's pages what servers can learn about the user: their IP
// address and their accounts.
class WalletPrivacyHandler : public mojom::WalletPrivacyHandler,
                             public TorLauncherObserver {
 public:
  WalletPrivacyHandler(
      mojo::PendingReceiver<mojom::WalletPrivacyHandler> receiver,
      Profile* profile);

  WalletPrivacyHandler(const WalletPrivacyHandler&) = delete;
  WalletPrivacyHandler& operator=(const WalletPrivacyHandler&) = delete;

  ~WalletPrivacyHandler() override;

  // mojom::WalletPrivacyHandler:
  void AddObserver(
      mojo::PendingRemote<mojom::WalletPrivacyObserver> observer) override;
  void GetTorStatus(GetTorStatusCallback callback) override;
  void SetUseTor(bool use_tor) override;
  void SetLockdownMode(bool is_on) override;
  void GetServerLogs(GetServerLogsCallback callback) override;
  void GetIpAddress(const std::optional<std::string>& account_unique_key,
                    GetIpAddressCallback callback) override;

 private:
  // TorLauncherObserver:
  void OnTorLauncherCrashed() override;
  void OnTorCrashed(int64_t pid) override;
  void OnTorLaunched(bool result, int64_t pid) override;
  void OnTorCircuitEstablished(bool result) override;

  void UpdateTorStatus();

  const raw_ptr<Profile> profile_;
  mojom::WalletTorStatus tor_status_ = mojom::WalletTorStatus::kUnavailable;
  bool is_lockdown_mode_on_ = false;
  PrefChangeRegistrar profile_prefs_registrar_;
#if BUILDFLAG(ENABLE_TOR)
  PrefChangeRegistrar local_state_registrar_;
  base::ScopedObservation<TorLauncherFactory, TorLauncherObserver>
      tor_observation_{this};
#endif
  mojo::RemoteSet<mojom::WalletPrivacyObserver> observers_;
  mojo::Receiver<mojom::WalletPrivacyHandler> receiver_;
};

}  // namespace brave_wallet

#endif  // BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_PRIVACY_HANDLER_H_
