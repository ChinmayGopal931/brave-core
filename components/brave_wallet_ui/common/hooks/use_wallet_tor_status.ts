// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  hasWalletPrivacyHandler,
  observeWalletTorState,
  WalletTorState,
} from './use_wallet_privacy'

/** Tells whether the requests of the wallet go through Tor. */
export const useWalletTorStatus = () => {
  // state
  const [torState, setTorState] = React.useState<WalletTorState>({
    isLockdownModeOn: false,
  })

  // effects
  React.useEffect(() => {
    if (!hasWalletPrivacyHandler()) {
      setTorState({
        torStatus: BraveWallet.WalletTorStatus.kUnavailable,
        isLockdownModeOn: false,
      })
      return
    }
    return observeWalletTorState(setTorState)
  }, [])

  return torState
}
