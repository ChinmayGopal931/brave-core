/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/brave_wallet/tor_request_queue.h"

#include <utility>

#include "base/functional/bind.h"
#include "base/location.h"
#include "base/time/time.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "brave/components/brave_wallet/browser/privacy/wallet_tor_status.h"
#include "brave/components/tor/tor_launcher_factory.h"
#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"

namespace brave_wallet {

namespace {

// Enough for a slow start of Tor. Pages load until their requests fail.
constexpr base::TimeDelta kMaxWaitTime = base::Minutes(1);

}  // namespace

TorRequestQueue::TorRequestQueue(Profile* profile) {
  profile_observation_.Observe(profile);
  pref_change_registrar_.Init(profile->GetPrefs());
  const auto on_pref_changed = base::BindRepeating(
      &TorRequestQueue::OnPrefChanged, base::Unretained(this));
  pref_change_registrar_.Add(kBraveWalletUseTor, on_pref_changed);
  pref_change_registrar_.Add(kBraveWalletLockdownMode, on_pref_changed);
}

TorRequestQueue::~TorRequestQueue() = default;

void TorRequestQueue::Add(base::OnceClosure send_request) {
  if (requests_.empty()) {
    timer_.Start(FROM_HERE, kMaxWaitTime, this, &TorRequestQueue::DropRequests);
  }
  if (!tor_observation_.IsObserving()) {
    tor_observation_.Observe(TorLauncherFactory::GetInstance());
  }
  requests_.push_back(std::move(send_request));
}

void TorRequestQueue::OnTorCircuitEstablished(bool result) {
  if (result) {
    SendRequests();
  }
}

void TorRequestQueue::OnProfileWillBeDestroyed(Profile* profile) {
  DropRequests();
  pref_change_registrar_.Reset();
  profile_observation_.Reset();
}

void TorRequestQueue::OnPrefChanged() {
  if (!IsTorRequired(*pref_change_registrar_.prefs())) {
    SendRequests();
  }
}

void TorRequestQueue::SendRequests() {
  timer_.Stop();
  for (auto& send_request : std::exchange(requests_, {})) {
    std::move(send_request).Run();
  }
}

void TorRequestQueue::DropRequests() {
  timer_.Stop();
  requests_.clear();
}

}  // namespace brave_wallet
