/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_BROWSER_BRAVE_WALLET_TOR_REQUEST_QUEUE_H_
#define BRAVE_BROWSER_BRAVE_WALLET_TOR_REQUEST_QUEUE_H_

#include <vector>

#include "base/functional/callback.h"
#include "base/scoped_observation.h"
#include "base/timer/timer.h"
#include "brave/components/tor/tor_launcher_observer.h"
#include "chrome/browser/profiles/profile_observer.h"
#include "components/prefs/pref_change_registrar.h"

class Profile;
class TorLauncherFactory;

namespace brave_wallet {

// Keeps requests of the wallet until Tor is connected or not required anymore.
// The network of the Tor profile would keep them too, but without an end if Tor
// can't connect.
class TorRequestQueue : public TorLauncherObserver, public ProfileObserver {
 public:
  explicit TorRequestQueue(Profile* profile);

  TorRequestQueue(const TorRequestQueue&) = delete;
  TorRequestQueue& operator=(const TorRequestQueue&) = delete;

  ~TorRequestQueue() override;

  // Runs `send_request` later, or drops it if that takes too long.
  void Add(base::OnceClosure send_request);

 private:
  // TorLauncherObserver:
  void OnTorCircuitEstablished(bool result) override;

  // ProfileObserver:
  void OnProfileWillBeDestroyed(Profile* profile) override;

  void OnPrefChanged();
  void SendRequests();
  void DropRequests();

  std::vector<base::OnceClosure> requests_;
  base::OneShotTimer timer_;
  PrefChangeRegistrar pref_change_registrar_;
  base::ScopedObservation<Profile, ProfileObserver> profile_observation_{this};
  base::ScopedObservation<TorLauncherFactory, TorLauncherObserver>
      tor_observation_{this};
};

}  // namespace brave_wallet

#endif  // BRAVE_BROWSER_BRAVE_WALLET_TOR_REQUEST_QUEUE_H_
