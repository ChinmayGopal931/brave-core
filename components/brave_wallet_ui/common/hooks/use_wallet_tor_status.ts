// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { loadTimeData } from '$web-common/loadTimeData'
import { isComponentInStorybook } from '$wallet/utils/string-utils'

// hooks
import { getWalletPrivacyHandler } from './use_wallet_privacy'

/**
 * Tells whether the requests of the wallet go through Tor. Undefined until the
 * browser has answered.
 */
export const useWalletTorStatus = () => {
  // state
  const [torStatus, setTorStatus] =
    React.useState<BraveWallet.WalletTorStatus>()

  // effects
  React.useEffect(() => {
    // Storybook and iOS don't have this interface.
    if (isComponentInStorybook() || loadTimeData.getBoolean('isIOS')) {
      setTorStatus(BraveWallet.WalletTorStatus.kUnavailable)
      return
    }
    // A change can come before the answer, which is old then.
    let isAnswerNeeded = true
    const observer = new BraveWallet.WalletPrivacyObserverReceiver({
      onTorStatusChanged: (status: BraveWallet.WalletTorStatus) => {
        isAnswerNeeded = false
        setTorStatus(status)
      },
    })
    const handler = getWalletPrivacyHandler()
    handler.addObserver(observer.$.bindNewPipeAndPassRemote())
    handler.getTorStatus().then(({ status }) => {
      if (isAnswerNeeded) {
        setTorStatus(status)
      }
    })
    return () => {
      isAnswerNeeded = false
      observer.$.close()
    }
  }, [])

  return torStatus
}
