// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// utils
import { loadTimeData } from '$web-common/loadTimeData'

// These features can be turned off on brave://flags.

export const isEarnEnabled = () => loadTimeData.getBoolean('isEarnEnabled')

export const isStocksEnabled = () => loadTimeData.getBoolean('isStocksEnabled')

export const isGaslessSwapEnabled = () =>
  loadTimeData.getBoolean('isGaslessSwapEnabled')

export const isPrivateBalanceEnabled = () =>
  loadTimeData.getBoolean('isPrivateBalanceEnabled')

export const isStealthReceiveEnabled = () =>
  loadTimeData.getBoolean('isStealthReceiveEnabled')

export const isTransactionPreviewEnabled = () =>
  loadTimeData.getBoolean('isTransactionPreviewEnabled')

/** The browser on iOS can't list the requests of the wallet or use Tor. */
export const isPrivacyPageAvailable = () => !loadTimeData.getBoolean('isIOS')
