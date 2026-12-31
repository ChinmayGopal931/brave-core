/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_balance_manager.h"

#include <utility>

#include "base/functional/bind.h"
#include "base/json/json_reader.h"
#include "brave/components/brave_wallet/browser/keyring_service.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_request_sender.h"
#include "brave/components/brave_wallet/browser/shielded_balance/shielded_sync_task.h"
#include "mojo/public/cpp/bindings/callback_helpers.h"

namespace brave_wallet {

namespace {

// Reads the relayer's answer to a payment.
bool IsPaymentConfirmed(std::optional<std::string> answer) {
  const auto dict =
      base::JSONReader::ReadDict(answer.value_or(""), base::JSON_PARSE_RFC);
  return dict && dict->FindBool("success").value_or(false);
}

}  // namespace

ShieldedBalanceManager::ShieldedBalanceManager(
    KeyringService& keyring_service,
    std::unique_ptr<ShieldedRequestSender> request_sender,
    CreateWalletCallback create_wallet_callback)
    : keyring_service_(keyring_service),
      request_sender_(std::move(request_sender)),
      create_wallet_callback_(std::move(create_wallet_callback)) {
  keyring_service_->AddObserver(
      keyring_observer_receiver_.BindNewPipeAndPassRemote());
}

ShieldedBalanceManager::~ShieldedBalanceManager() = default;

void ShieldedBalanceManager::Bind(
    mojo::PendingReceiver<mojom::WalletShieldHandler> receiver) {
  receiver_.Bind(std::move(receiver));
}

void ShieldedBalanceManager::GetBalance(GetBalanceCallback callback) {
  if (!EnsureWallet()) {
    std::move(callback).Run(nullptr);
    return;
  }
  Sync(base::BindOnce(&ShieldedBalanceManager::OnSyncedForBalance,
                      weak_ptr_factory_.GetWeakPtr(),
                      mojo::WrapCallbackWithDefaultInvokeIfNotRun(
                          std::move(callback), nullptr)));
}

void ShieldedBalanceManager::CreateDeposit(const std::string& amount,
                                           CreateDepositCallback callback) {
  if (!EnsureWallet()) {
    std::move(callback).Run({});
    return;
  }
  // The secrets of a deposit depend on the number of deposits before it.
  Sync(base::BindOnce(
      &ShieldedBalanceManager::OnSyncedForDeposit,
      weak_ptr_factory_.GetWeakPtr(), amount,
      mojo::WrapCallbackWithDefaultInvokeIfNotRun(
          std::move(callback), std::vector<mojom::ShieldTransactionPtr>())));
}

void ShieldedBalanceManager::CreateExit(uint32_t deposit,
                                        CreateExitCallback callback) {
  if (!EnsureWallet()) {
    std::move(callback).Run(nullptr);
    return;
  }
  // The proof is for what is left of the deposit now.
  Sync(base::BindOnce(&ShieldedBalanceManager::OnSyncedForExit,
                      weak_ptr_factory_.GetWeakPtr(), deposit,
                      mojo::WrapCallbackWithDefaultInvokeIfNotRun(
                          std::move(callback), nullptr)));
}

void ShieldedBalanceManager::PreparePayment(const std::string& to,
                                            const std::string& amount,
                                            PreparePaymentCallback callback) {
  DropPayment();
  if (!EnsureWallet()) {
    std::move(callback).Run(nullptr);
    return;
  }
  pending_payment_.emplace(to, amount,
                           mojo::WrapCallbackWithDefaultInvokeIfNotRun(
                               std::move(callback), nullptr));
  // The proof only counts for the newest list of approved deposits.
  Sync(base::BindOnce(&ShieldedBalanceManager::OnSyncedForPayment,
                      payment_weak_ptr_factory_.GetWeakPtr()));
}

void ShieldedBalanceManager::SendPayment(SendPaymentCallback callback) {
  if (!payment_request_) {
    std::move(callback).Run(false);
    return;
  }
  request_sender_->Send(
      *std::exchange(payment_request_, std::nullopt),
      base::BindOnce(&IsPaymentConfirmed).Then(std::move(callback)));
}

void ShieldedBalanceManager::WalletRestored() {
  // It can replace another wallet without a `WalletReset`.
  Reset();
}

void ShieldedBalanceManager::WalletReset() {
  Reset();
}

void ShieldedBalanceManager::Locked() {
  Reset();
}

bool ShieldedBalanceManager::EnsureWallet() {
  const auto& key = keyring_service_->privacy_pools_key();
  if (key.empty()) {
    return false;
  }
  if (!wallet_) {
    wallet_ = create_wallet_callback_.Run(key);
  }
  return true;
}

void ShieldedBalanceManager::Reset() {
  weak_ptr_factory_.InvalidateWeakPtrs();
  sync_task_.reset();
  sync_callbacks_.clear();
  DropPayment();
  wallet_.Reset();
}

void ShieldedBalanceManager::Sync(SyncCallback callback) {
  sync_callbacks_.push_back(std::move(callback));
  if (sync_task_) {
    return;
  }
  sync_task_ = std::make_unique<ShieldedSyncTask>(
      wallet_, *request_sender_,
      base::BindOnce(&ShieldedBalanceManager::OnSynced,
                     weak_ptr_factory_.GetWeakPtr()));
  sync_task_->Start();
}

void ShieldedBalanceManager::OnSynced(bool success) {
  sync_task_.reset();
  for (auto& callback : std::exchange(sync_callbacks_, {})) {
    std::move(callback).Run(success);
  }
}

void ShieldedBalanceManager::OnSyncedForBalance(GetBalanceCallback callback,
                                                bool success) {
  if (!success) {
    std::move(callback).Run(nullptr);
    return;
  }
  wallet_.AsyncCall(&ShieldedWallet::GetBalance).Then(std::move(callback));
}

void ShieldedBalanceManager::OnSyncedForDeposit(const std::string& amount,
                                                CreateDepositCallback callback,
                                                bool success) {
  if (!success) {
    std::move(callback).Run({});
    return;
  }
  wallet_.AsyncCall(&ShieldedWallet::CreateDeposit)
      .WithArgs(amount)
      .Then(std::move(callback));
}

void ShieldedBalanceManager::OnSyncedForExit(uint32_t deposit,
                                             CreateExitCallback callback,
                                             bool success) {
  if (!success) {
    std::move(callback).Run(nullptr);
    return;
  }
  wallet_.AsyncCall(&ShieldedWallet::CreateExit)
      .WithArgs(deposit)
      .Then(std::move(callback));
}

void ShieldedBalanceManager::OnSyncedForPayment(bool success) {
  if (!success) {
    DropPayment();
    return;
  }
  wallet_.AsyncCall(&ShieldedWallet::CreateQuoteRequest)
      .WithArgs(pending_payment_->to, pending_payment_->amount)
      .Then(base::BindOnce(&ShieldedBalanceManager::OnQuoteRequest,
                           payment_weak_ptr_factory_.GetWeakPtr()));
}

void ShieldedBalanceManager::OnQuoteRequest(
    std::optional<ShieldedRequest> request) {
  if (!request) {
    DropPayment();
    return;
  }
  request_sender_->Send(*request,
                        base::BindOnce(&ShieldedBalanceManager::OnQuote,
                                       payment_weak_ptr_factory_.GetWeakPtr()));
}

void ShieldedBalanceManager::OnQuote(std::optional<std::string> quote) {
  if (!quote) {
    DropPayment();
    return;
  }
  wallet_.AsyncCall(&ShieldedWallet::CreatePayment)
      .WithArgs(pending_payment_->to, pending_payment_->amount,
                *std::move(quote))
      .Then(base::BindOnce(&ShieldedBalanceManager::OnPaymentPrepared,
                           payment_weak_ptr_factory_.GetWeakPtr()));
}

void ShieldedBalanceManager::OnPaymentPrepared(
    std::optional<PreparedShieldedPayment> prepared) {
  if (!prepared) {
    DropPayment();
    return;
  }
  auto callback = std::move(pending_payment_->callback);
  pending_payment_.reset();
  payment_request_ = std::move(prepared->request);
  std::move(callback).Run(std::move(prepared->payment));
}

void ShieldedBalanceManager::DropPayment() {
  payment_weak_ptr_factory_.InvalidateWeakPtrs();
  pending_payment_.reset();
  payment_request_.reset();
}

}  // namespace brave_wallet
