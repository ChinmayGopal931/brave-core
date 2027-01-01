/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_TOR_WINDOW_H_
#define BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_TOR_WINDOW_H_

class GURL;
class Profile;

namespace brave_wallet {

// Websites such as block explorers learn from `url` which accounts or
// transactions belong to the visitor. In lockdown mode, they open in a private
// window with Tor or not at all. Returns false if `url` can open in a tab.
bool MaybeOpenInTorWindow(Profile* profile, const GURL& url);

}  // namespace brave_wallet

#endif  // BRAVE_BROWSER_UI_WEBUI_BRAVE_WALLET_WALLET_TOR_WINDOW_H_
