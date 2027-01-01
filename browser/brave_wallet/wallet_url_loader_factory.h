/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_BROWSER_BRAVE_WALLET_WALLET_URL_LOADER_FACTORY_H_
#define BRAVE_BROWSER_BRAVE_WALLET_WALLET_URL_LOADER_FACTORY_H_

#include <cstdint>
#include <map>
#include <memory>
#include <set>
#include <string>
#include <utility>
#include <vector>

#include "base/containers/lru_cache.h"
#include "base/memory/scoped_refptr.h"
#include "base/memory/weak_ptr.h"
#include "brave/components/brave_wallet/browser/keyring_service_observer_base.h"
#include "brave/components/brave_wallet/browser/privacy/request_account_finder.h"
#include "brave/components/brave_wallet/common/brave_wallet.mojom.h"
#include "brave/components/brave_wallet/common/wallet_privacy.mojom-forward.h"
#include "brave/components/tor/buildflags/buildflags.h"
#include "mojo/public/cpp/bindings/pending_receiver.h"
#include "mojo/public/cpp/bindings/pending_remote.h"
#include "mojo/public/cpp/bindings/receiver.h"
#include "mojo/public/cpp/bindings/receiver_set.h"
#include "net/base/isolation_info.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "services/network/public/mojom/url_loader.mojom-forward.h"
#include "services/network/public/mojom/url_loader_factory.mojom.h"

class Profile;

namespace brave_wallet {

class KeyringService;

#if BUILDFLAG(ENABLE_TOR)
class TorRequestQueue;
#endif

// Sends the requests of the wallet's services and loads the images of its
// pages. If `IsTorRequired`, this goes through Tor or fails, and waits for the
// connection to Tor before. Only requests to this computer don't need Tor.
//
// Some servers still see the IP address, because their requests don't come
// here: the browser loads the frame with `kTrezorConnectURL` by itself and
// updates the wallet's data files like its other components, and Brave Rewards
// asks for the balance that the pages show. `kBraveWalletLockdownMode` blocks
// Trezor and Brave Rewards.
//
// With Tor, a request with the address of exactly one account uses a circuit of
// that account, and each transaction has a circuit too. So the IP address
// doesn't tell which other accounts the user has. All other requests to a site
// share a circuit.
class WalletURLLoaderFactory : public network::SharedURLLoaderFactory,
                               public KeyringServiceObserverBase {
 public:
  static scoped_refptr<WalletURLLoaderFactory> GetForProfile(Profile* profile);

  // Starts Tor and returns the profile whose requests go through it. Null while
  // `profile` can't use Tor.
  static Profile* GetTorProfile(Profile* profile);

  explicit WalletURLLoaderFactory(Profile* profile);

  WalletURLLoaderFactory(const WalletURLLoaderFactory&) = delete;
  WalletURLLoaderFactory& operator=(const WalletURLLoaderFactory&) = delete;

  // The log is only kept in memory.
  std::vector<mojom::WalletServerLogPtr> GetServerLogs() const;

  // Requests with the isolation info of a key, such as the unique key of an
  // account, share a Tor circuit that other requests don't use.
  net::IsolationInfo GetIsolationInfo(const std::string& key);
  void Isolate(const std::string& key, network::ResourceRequest& request);

  // network::SharedURLLoaderFactory:
  void CreateLoaderAndStart(
      mojo::PendingReceiver<network::mojom::URLLoader> loader,
      int32_t request_id,
      uint32_t options,
      const network::ResourceRequest& request,
      mojo::PendingRemote<network::mojom::URLLoaderClient> client,
      const net::MutableNetworkTrafficAnnotationTag& traffic_annotation)
      override;
  void Clone(mojo::PendingReceiver<network::mojom::URLLoaderFactory> receiver)
      override;
  std::unique_ptr<network::PendingSharedURLLoaderFactory> Clone() override;

 private:
  ~WalletURLLoaderFactory() override;

  // KeyringServiceObserverBase:
  void WalletRestored() override;
  void WalletReset() override;

  // Returns null as long as the profile has no wallet service.
  KeyringService* GetKeyringService();

  void ForgetAccounts();

  void LogRequest(const std::string& host,
                  bool used_tor,
                  const std::set<std::string>& accounts);

  base::WeakPtr<Profile> profile_;
  RequestAccountFinder account_finder_;
  // The key is the host and whether the requests went through Tor.
  std::map<std::pair<std::string, bool>, mojom::WalletServerLogPtr>
      server_logs_;
  base::LRUCache<std::string, net::IsolationInfo> isolation_infos_;
  mojo::Receiver<mojom::KeyringServiceObserver> keyring_observer_receiver_{
      this};
  mojo::ReceiverSet<network::mojom::URLLoaderFactory> receivers_;
#if BUILDFLAG(ENABLE_TOR)
  std::unique_ptr<TorRequestQueue> tor_request_queue_;
#endif
};

}  // namespace brave_wallet

#endif  // BRAVE_BROWSER_BRAVE_WALLET_WALLET_URL_LOADER_FACTORY_H_
