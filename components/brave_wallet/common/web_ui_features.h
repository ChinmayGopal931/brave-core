/* Copyright (c) 2026 The Brave Authors. All rights reserved.
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at https://mozilla.org/MPL/2.0/. */

#ifndef BRAVE_COMPONENTS_BRAVE_WALLET_COMMON_WEB_UI_FEATURES_H_
#define BRAVE_COMPONENTS_BRAVE_WALLET_COMMON_WEB_UI_FEATURES_H_

#include "base/values.h"

namespace brave_wallet {

// The optional features of the wallet's pages, by their names in
// `loadTimeData`.
base::DictValue GetWebUIFeatures();

}  // namespace brave_wallet

#endif  // BRAVE_COMPONENTS_BRAVE_WALLET_COMMON_WEB_UI_FEATURES_H_
