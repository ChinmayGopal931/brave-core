/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/brave_wallet/wallet_url_loader_factory.h"

#include <algorithm>
#include <optional>

#include "base/containers/to_vector.h"
#include "base/functional/bind.h"
#include "base/supports_user_data.h"
#include "base/time/time.h"
#include "brave/browser/brave_wallet/brave_wallet_service_factory.h"
#include "brave/components/brave_wallet/browser/brave_wallet_service.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/common/wallet_privacy.mojom.h"
#include "brave/components/tor/buildflags/buildflags.h"
#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"
#include "content/public/browser/storage_partition.h"
#include "net/base/url_util.h"
#include "services/network/public/cpp/cross_thread_pending_shared_url_loader_factory.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/mojom/fetch_api.mojom.h"

#if BUILDFLAG(ENABLE_TOR)
#include "brave/browser/brave_wallet/tor_request_queue.h"
#include "brave/browser/tor/tor_profile_manager.h"
#include "brave/components/tor/tor_launcher_factory.h"
#endif

namespace brave_wallet {

namespace {

constexpr char kUserDataKey[] = "WalletURLLoaderFactory";

// Enough for all accounts. Websites can look up any number of transactions.
constexpr size_t kMaxIsolationInfos = 1000;

}  // namespace

// static
scoped_refptr<WalletURLLoaderFactory> WalletURLLoaderFactory::GetForProfile(
    Profile* profile) {
  using Adapter = base::UserDataAdapter<WalletURLLoaderFactory>;
  if (auto* factory = Adapter::Get(profile, kUserDataKey)) {
    return base::WrapRefCounted(factory);
  }
  auto factory = base::MakeRefCounted<WalletURLLoaderFactory>(profile);
  profile->SetUserData(kUserDataKey, std::make_unique<Adapter>(factory.get()));
  return factory;
}

// static
Profile* WalletURLLoaderFactory::GetTorProfile(Profile* profile) {
#if BUILDFLAG(ENABLE_TOR)
  // The Tor profile is destroyed shortly after its last window was closed. In
  // between, TorProfileManager would keep a pointer to it that nobody clears.
  auto* tor_profile = profile->GetOriginalProfile()->GetOffTheRecordProfile(
      Profile::OTRProfileID::TorID(), /*create_if_needed=*/false);
  if (tor_profile && tor_profile->ShutdownStarted()) {
    return nullptr;
  }
  return TorProfileManager::GetInstance().GetTorProfile(profile);
#else
  return nullptr;
#endif
}

WalletURLLoaderFactory::WalletURLLoaderFactory(Profile* profile)
    : profile_(profile->GetWeakPtr()), isolation_infos_(kMaxIsolationInfos) {
#if BUILDFLAG(ENABLE_TOR)
  tor_request_queue_ = std::make_unique<TorRequestQueue>(profile);
#endif
}

WalletURLLoaderFactory::~WalletURLLoaderFactory() = default;

std::vector<mojom::WalletServerLogPtr> WalletURLLoaderFactory::GetServerLogs()
    const {
  return base::ToVector(
      server_logs_, [](const auto& entry) { return entry.second->Clone(); });
}

net::IsolationInfo WalletURLLoaderFactory::GetIsolationInfo(
    const std::string& key) {
  auto it = isolation_infos_.Get(key);
  if (it == isolation_infos_.end()) {
    it = isolation_infos_.Put(
        key, net::IsolationInfo::CreateTransient(/*nonce=*/std::nullopt));
  }
  return it->second;
}

void WalletURLLoaderFactory::Isolate(const std::string& key,
                                     network::ResourceRequest& request) {
  if (!request.trusted_params) {
    request.trusted_params.emplace();
  }
  request.trusted_params->isolation_info = GetIsolationInfo(key);
}

void WalletURLLoaderFactory::CreateLoaderAndStart(
    mojo::PendingReceiver<network::mojom::URLLoader> loader,
    int32_t request_id,
    uint32_t options,
    const network::ResourceRequest& request,
    mojo::PendingRemote<network::mojom::URLLoaderClient> client,
    const net::MutableNetworkTrafficAnnotationTag& traffic_annotation) {
  Profile* profile = profile_.get();
  if (!profile) {
    return;
  }

  std::set<std::string> accounts;
  if (KeyringService* keyring_service = GetKeyringService()) {
    accounts = account_finder_.FindAccounts(request, *keyring_service);
  }
  const bool is_localhost = net::IsLocalhost(request.url);
  network::ResourceRequest new_request(request);
  bool use_tor = false;
  if (profile->GetPrefs()->GetBoolean(kBraveWalletUseTor)) {
    if (is_localhost) {
      // A redirect could lead to a server.
      new_request.redirect_mode = network::mojom::RedirectMode::kError;
    } else {
      use_tor = true;
      profile = GetTorProfile(profile);
      if (!profile) {
        return;
      }
#if BUILDFLAG(ENABLE_TOR)
      if (!TorLauncherFactory::GetInstance()->IsTorConnected()) {
        tor_request_queue_->Add(base::BindOnce(
            &WalletURLLoaderFactory::CreateLoaderAndStart,
            base::Unretained(this), std::move(loader), request_id, options,
            request, std::move(client), traffic_annotation));
        return;
      }
#endif
      const bool is_isolated =
          request.trusted_params &&
          !request.trusted_params->isolation_info.IsEmpty();
      if (!is_isolated) {
        // First, because the address in a transaction can be its receiver.
        if (auto transaction_key = GetTransactionKey(request)) {
          Isolate(*transaction_key, new_request);
        } else if (accounts.size() == 1) {
          Isolate(*accounts.begin(), new_request);
        }
      }
    }
  }

  if (!is_localhost) {
    LogRequest(request.url.GetHost(), use_tor, accounts);
  }

  profile->GetDefaultStoragePartition()
      ->GetURLLoaderFactoryForBrowserProcess()
      ->CreateLoaderAndStart(std::move(loader), request_id, options,
                             new_request, std::move(client),
                             traffic_annotation);
}

void WalletURLLoaderFactory::Clone(
    mojo::PendingReceiver<network::mojom::URLLoaderFactory> receiver) {
  receivers_.Add(this, std::move(receiver));
}

std::unique_ptr<network::PendingSharedURLLoaderFactory>
WalletURLLoaderFactory::Clone() {
  return std::make_unique<network::CrossThreadPendingSharedURLLoaderFactory>(
      base::WrapRefCounted<network::SharedURLLoaderFactory>(this));
}

void WalletURLLoaderFactory::WalletRestored() {
  // It can replace another wallet without a `WalletReset`.
  ForgetAccounts();
}

void WalletURLLoaderFactory::WalletReset() {
  ForgetAccounts();
}

KeyringService* WalletURLLoaderFactory::GetKeyringService() {
  auto* wallet_service =
      BraveWalletServiceFactory::GetExistingServiceForContext(profile_.get());
  if (!wallet_service) {
    return nullptr;
  }
  auto* keyring_service = wallet_service->keyring_service();
  if (!keyring_observer_receiver_.is_bound()) {
    keyring_service->AddObserver(
        keyring_observer_receiver_.BindNewPipeAndPassRemote());
  }
  return keyring_service;
}

void WalletURLLoaderFactory::ForgetAccounts() {
  server_logs_.clear();
  // Accounts of the next wallet can have the same keys.
  isolation_infos_.Clear();
}

void WalletURLLoaderFactory::LogRequest(const std::string& host,
                                        bool used_tor,
                                        const std::set<std::string>& accounts) {
  mojom::WalletServerLogPtr& log = server_logs_[{host, used_tor}];
  if (!log) {
    log = mojom::WalletServerLog::New();
    log->host = host;
    log->used_tor = used_tor;
  }
  log->request_count++;
  log->last_request_time = base::Time::Now();
  for (const auto& account : accounts) {
    if (!std::ranges::contains(log->accounts, account)) {
      log->accounts.push_back(account);
    }
  }
}

}  // namespace brave_wallet
