/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/ui/webui/brave_wallet/wallet_privacy_handler.h"

#include <utility>

#include "base/functional/bind.h"
#include "brave/browser/brave_wallet/wallet_url_loader_factory.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/browser/privacy/ip_address_request.h"
#include "brave/components/brave_wallet/browser/privacy/wallet_tor_status.h"
#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"
#include "net/base/isolation_info.h"

#if BUILDFLAG(ENABLE_TOR)
#include "brave/browser/tor/tor_profile_service_factory.h"
#include "brave/components/tor/pref_names.h"
#include "brave/components/tor/tor_launcher_factory.h"
#include "chrome/browser/browser_process.h"
#endif

namespace brave_wallet {

namespace {

bool IsTorEnabled(Profile* profile) {
#if BUILDFLAG(ENABLE_TOR)
  return !TorProfileServiceFactory::IsTorDisabled(profile);
#else
  return false;
#endif
}

bool IsTorConnected() {
#if BUILDFLAG(ENABLE_TOR)
  return TorLauncherFactory::GetInstance()->IsTorConnected();
#else
  return false;
#endif
}

}  // namespace

WalletPrivacyHandler::WalletPrivacyHandler(
    mojo::PendingReceiver<mojom::WalletPrivacyHandler> receiver,
    Profile* profile)
    : profile_(profile), receiver_(this, std::move(receiver)) {
  const auto update_tor_status = base::BindRepeating(
      &WalletPrivacyHandler::UpdateTorStatus, base::Unretained(this));
  profile_prefs_registrar_.Init(profile_->GetPrefs());
  profile_prefs_registrar_.Add(kBraveWalletUseTor, update_tor_status);
  profile_prefs_registrar_.Add(kBraveWalletLockdownMode, update_tor_status);
#if BUILDFLAG(ENABLE_TOR)
  local_state_registrar_.Init(g_browser_process->local_state());
  local_state_registrar_.Add(tor::prefs::kTorDisabled, update_tor_status);
  tor_observation_.Observe(TorLauncherFactory::GetInstance());
#endif
  UpdateTorStatus();
}

WalletPrivacyHandler::~WalletPrivacyHandler() = default;

void WalletPrivacyHandler::AddObserver(
    mojo::PendingRemote<mojom::WalletPrivacyObserver> observer) {
  observers_.Add(std::move(observer));
}

void WalletPrivacyHandler::GetTorStatus(GetTorStatusCallback callback) {
  // The last Tor window stops Tor without an event.
  UpdateTorStatus();
  if (tor_status_ == mojom::WalletTorStatus::kConnecting) {
    // Otherwise, nothing would connect before the wallet's next request.
    WalletURLLoaderFactory::GetTorProfile(profile_);
  }
  std::move(callback).Run(tor_status_, is_lockdown_mode_on_);
}

void WalletPrivacyHandler::SetUseTor(bool use_tor) {
  if (use_tor && !IsTorEnabled(profile_)) {
    return;
  }
  profile_->GetPrefs()->SetBoolean(kBraveWalletUseTor, use_tor);
  if (use_tor) {
    // Starts Tor, so that the next request doesn't have to wait for it.
    WalletURLLoaderFactory::GetTorProfile(profile_);
  }
}

void WalletPrivacyHandler::SetLockdownMode(bool is_on) {
  if (is_on && !IsTorEnabled(profile_)) {
    return;
  }
  profile_->GetPrefs()->SetBoolean(kBraveWalletLockdownMode, is_on);
  if (is_on) {
    // So that the end of lockdown mode doesn't show the IP address.
    SetUseTor(true);
  }
}

void WalletPrivacyHandler::GetServerLogs(GetServerLogsCallback callback) {
  std::move(callback).Run(
      WalletURLLoaderFactory::GetForProfile(profile_)->GetServerLogs());
}

void WalletPrivacyHandler::GetIpAddress(
    const std::optional<std::string>& account_unique_key,
    GetIpAddressCallback callback) {
  const auto factory = WalletURLLoaderFactory::GetForProfile(profile_);
  RequestIpAddress(*factory,
                   account_unique_key
                       ? factory->GetIsolationInfo(*account_unique_key)
                       : net::IsolationInfo(),
                   std::move(callback));
}

void WalletPrivacyHandler::OnTorLauncherCrashed() {
  UpdateTorStatus();
}

void WalletPrivacyHandler::OnTorCrashed(int64_t pid) {
  UpdateTorStatus();
}

void WalletPrivacyHandler::OnTorLaunched(bool result, int64_t pid) {
  UpdateTorStatus();
}

void WalletPrivacyHandler::OnTorCircuitEstablished(bool result) {
  UpdateTorStatus();
}

void WalletPrivacyHandler::UpdateTorStatus() {
  const PrefService& prefs = *profile_->GetPrefs();
  const mojom::WalletTorStatus tor_status = GetWalletTorStatus(
      IsTorRequired(prefs), IsTorEnabled(profile_), IsTorConnected());
  const bool is_lockdown_mode_on = prefs.GetBoolean(kBraveWalletLockdownMode);
  if (tor_status == tor_status_ &&
      is_lockdown_mode_on == is_lockdown_mode_on_) {
    return;
  }
  tor_status_ = tor_status;
  is_lockdown_mode_on_ = is_lockdown_mode_on;
  for (const auto& observer : observers_) {
    observer->OnTorStatusChanged(tor_status_, is_lockdown_mode_on_);
  }
}

}  // namespace brave_wallet
