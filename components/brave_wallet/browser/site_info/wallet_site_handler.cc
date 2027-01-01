/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/site_info/wallet_site_handler.h"

#include <utility>

#include "base/functional/bind.h"
#include "brave/components/brave_wallet/browser/blockchain_registry.h"
#include "brave/components/brave_wallet/browser/site_info/popular_site_utils.h"
#include "components/history/core/browser/history_service.h"
#include "components/history/core/browser/history_types.h"
#include "url/gurl.h"

namespace brave_wallet {

namespace {

void OnGetVisitCount(mojom::WalletSiteInfoPtr site_info,
                     mojom::WalletSiteHandler::GetSiteInfoCallback callback,
                     history::VisibleVisitCountToHostResult result) {
  if (result.success && result.count > 0) {
    site_info->visit_count = result.count;
    site_info->first_visit_time = result.first_visit;
  }
  std::move(callback).Run(std::move(site_info));
}

}  // namespace

WalletSiteHandler::WalletSiteHandler(
    mojo::PendingReceiver<mojom::WalletSiteHandler> receiver,
    history::HistoryService* history_service)
    : history_service_(history_service), receiver_(this, std::move(receiver)) {}

WalletSiteHandler::~WalletSiteHandler() = default;

void WalletSiteHandler::GetSiteInfo(const GURL& url,
                                    GetSiteInfoCallback callback) {
  const auto& popular_hosts =
      BlockchainRegistry::GetInstance()->popular_app_hosts();
  auto site_info = mojom::WalletSiteInfo::New();
  site_info->is_popular = IsPopularHost(url.host(), popular_hosts);
  site_info->similar_host = FindSimilarPopularHost(url.host(), popular_hosts);

  if (!history_service_) {
    std::move(callback).Run(std::move(site_info));
    return;
  }
  history_service_->GetVisibleVisitCountToHost(
      url,
      base::BindOnce(&OnGetVisitCount, std::move(site_info),
                     std::move(callback)),
      &task_tracker_);
}

}  // namespace brave_wallet
