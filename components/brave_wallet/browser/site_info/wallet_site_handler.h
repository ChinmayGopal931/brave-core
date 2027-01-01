/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SITE_INFO_WALLET_SITE_HANDLER_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SITE_INFO_WALLET_SITE_HANDLER_H_

#include "base/memory/raw_ptr.h"
#include "base/task/cancelable_task_tracker.h"
#include "brave/components/brave_wallet/common/wallet_site.mojom.h"
#include "mojo/public/cpp/bindings/pending_receiver.h"
#include "mojo/public/cpp/bindings/receiver.h"

class GURL;

namespace history {
class HistoryService;
}  // namespace history

namespace brave_wallet {

// Tells the wallet's pages what the browser knows about a website.
class WalletSiteHandler : public mojom::WalletSiteHandler {
 public:
  // `history_service` is null if the profile has no history.
  WalletSiteHandler(mojo::PendingReceiver<mojom::WalletSiteHandler> receiver,
                    history::HistoryService* history_service);

  WalletSiteHandler(const WalletSiteHandler&) = delete;
  WalletSiteHandler& operator=(const WalletSiteHandler&) = delete;

  ~WalletSiteHandler() override;

  // mojom::WalletSiteHandler:
  void GetSiteInfo(const GURL& url, GetSiteInfoCallback callback) override;

 private:
  const raw_ptr<history::HistoryService> history_service_;
  base::CancelableTaskTracker task_tracker_;
  mojo::Receiver<mojom::WalletSiteHandler> receiver_;
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SITE_INFO_WALLET_SITE_HANDLER_H_
