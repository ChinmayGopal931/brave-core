/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_SYNC_TASK_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_SYNC_TASK_H_

#include <cstddef>
#include <optional>
#include <string>

#include "base/functional/callback.h"
#include "base/memory/raw_ref.h"
#include "base/memory/weak_ptr.h"
#include "base/threading/sequence_bound.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"

namespace brave_wallet {

class ShieldedRequestSender;

// Gets the answers that a `ShieldedWallet` needs to find the user's deposits
// and payments, until it asks for nothing more.
class ShieldedSyncTask {
 public:
  using DoneCallback = base::OnceCallback<void(bool success)>;

  // `callback` can delete this object.
  ShieldedSyncTask(const base::SequenceBound<ShieldedWallet>& wallet,
                   ShieldedRequestSender& request_sender,
                   DoneCallback callback);

  ShieldedSyncTask(const ShieldedSyncTask&) = delete;
  ShieldedSyncTask& operator=(const ShieldedSyncTask&) = delete;

  ~ShieldedSyncTask();

  void Start();

 private:
  void OnRequests(std::optional<ShieldedWallet::Requests> requests);
  void SendNextBatch();
  void OnAnswer(size_t index, std::optional<std::string> answer);
  void OnBatchAnswered();

  const raw_ref<const base::SequenceBound<ShieldedWallet>> wallet_;
  const raw_ref<ShieldedRequestSender> request_sender_;
  DoneCallback callback_;

  ShieldedWallet::Requests requests_;
  // One for each request that was sent.
  ShieldedWallet::Answers answers_;

  base::WeakPtrFactory<ShieldedSyncTask> weak_ptr_factory_{this};
};

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_BROWSER_SHIELDED_BALANCE_SHIELDED_SYNC_TASK_H_
