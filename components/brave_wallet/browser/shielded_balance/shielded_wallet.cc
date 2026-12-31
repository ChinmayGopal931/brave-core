/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#include "brave/components/brave_wallet/browser/shielded_balance/shielded_wallet.h"

namespace brave_wallet {

ShieldedRequest::ShieldedRequest() = default;
ShieldedRequest::ShieldedRequest(const ShieldedRequest&) = default;
ShieldedRequest& ShieldedRequest::operator=(const ShieldedRequest&) = default;
ShieldedRequest::ShieldedRequest(ShieldedRequest&&) = default;
ShieldedRequest& ShieldedRequest::operator=(ShieldedRequest&&) = default;
ShieldedRequest::~ShieldedRequest() = default;

PreparedShieldedPayment::PreparedShieldedPayment() = default;
PreparedShieldedPayment::PreparedShieldedPayment(PreparedShieldedPayment&&) =
    default;
PreparedShieldedPayment& PreparedShieldedPayment::operator=(
    PreparedShieldedPayment&&) = default;
PreparedShieldedPayment::~PreparedShieldedPayment() = default;

}  // namespace brave_wallet
