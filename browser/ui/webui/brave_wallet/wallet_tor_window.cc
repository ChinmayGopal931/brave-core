/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/browser/ui/webui/brave_wallet/wallet_tor_window.h"

#include "brave/browser/brave_wallet/wallet_url_loader_factory.h"
#include "brave/browser/tor/tor_profile_manager.h"
#include "brave/components/brave_wallet/browser/pref_names.h"
#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"
#include "url/gurl.h"
#include "url/origin.h"

namespace brave_wallet {

bool MaybeOpenInTorWindow(Profile* profile, const GURL& url) {
  if (!profile->GetPrefs()->GetBoolean(kBraveWalletLockdownMode)) {
    return false;
  }
  if (WalletURLLoaderFactory::GetTorProfile(profile)) {
    // The opaque initiator makes this a cross-site request, like in a tab.
    TorProfileManager::SwitchToTorProfile(profile, url, url::Origin());
  }
  return true;
}

}  // namespace brave_wallet
