/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_sync_task.h"

#include <algorithm>
#include <utility>

#include "base/barrier_closure.h"
#include "base/functional/bind.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_request_sender.h"

namespace brave_wallet {

namespace {

// The first sync needs more than 2,000 requests. If all were made at once, some
// could time out while they wait for a connection.
constexpr size_t kMaxParallelRequests = 50;

}  // namespace

ShieldedSyncTask::ShieldedSyncTask(
    const base::SequenceBound<ShieldedWallet>& wallet,
    ShieldedRequestSender& request_sender,
    DoneCallback callback)
    : wallet_(wallet),
      request_sender_(request_sender),
      callback_(std::move(callback)) {}

ShieldedSyncTask::~ShieldedSyncTask() = default;

void ShieldedSyncTask::Start() {
  wallet_->AsyncCall(&ShieldedWallet::StartSync)
      .Then(base::BindOnce(&ShieldedSyncTask::OnRequests,
                           weak_ptr_factory_.GetWeakPtr()));
}

void ShieldedSyncTask::OnRequests(
    std::optional<ShieldedWallet::Requests> requests) {
  if (!requests || requests->empty()) {
    std::move(callback_).Run(/*success=*/requests.has_value());
    return;
  }
  requests_ = *std::move(requests);
  answers_.clear();
  SendNextBatch();
}

void ShieldedSyncTask::SendNextBatch() {
  const size_t begin = answers_.size();
  const size_t end = std::min(begin + kMaxParallelRequests, requests_.size());
  answers_.resize(end);
  const auto barrier_closure = base::BarrierClosure(
      end - begin, base::BindOnce(&ShieldedSyncTask::OnBatchAnswered,
                                  weak_ptr_factory_.GetWeakPtr()));
  for (size_t i = begin; i < end; ++i) {
    request_sender_->Send(requests_[i],
                          base::BindOnce(&ShieldedSyncTask::OnAnswer,
                                         weak_ptr_factory_.GetWeakPtr(), i)
                              .Then(barrier_closure));
  }
}

void ShieldedSyncTask::OnAnswer(size_t index,
                                std::optional<std::string> answer) {
  answers_[index] = std::move(answer);
}

void ShieldedSyncTask::OnBatchAnswered() {
  if (answers_.size() == requests_.size()) {
    // The wallet knows if it can do without a missing answer.
    wallet_->AsyncCall(&ShieldedWallet::ContinueSync)
        .WithArgs(std::exchange(answers_, {}))
        .Then(base::BindOnce(&ShieldedSyncTask::OnRequests,
                             weak_ptr_factory_.GetWeakPtr()));
    return;
  }
  if (std::ranges::any_of(answers_,
                          [](const auto& answer) { return !answer; })) {
    // Don't wait for the timeouts of all other requests.
    std::move(callback_).Run(/*success=*/false);
    return;
  }
  SendNextBatch();
}

}  // namespace brave_wallet
