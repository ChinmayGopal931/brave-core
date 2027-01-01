// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

let siteHandler: BraveWallet.WalletSiteHandlerRemote | undefined

/** Returns undefined if nothing can answer, like in Storybook. */
const getSiteInfo = async (url: string) => {
  try {
    siteHandler ??= BraveWallet.WalletSiteHandler.getRemote()
    const { siteInfo } = await siteHandler.getSiteInfo({ url })
    return siteInfo
  } catch {
    return undefined
  }
}

/** Compares a website with popular ones and with the browsing history. */
export const useWalletSiteInfo = (origin: string) => {
  // state
  const [siteInfo, setSiteInfo] = React.useState<BraveWallet.WalletSiteInfo>()

  // effects
  React.useEffect(() => {
    let isCurrent = true
    setSiteInfo(undefined)
    getSiteInfo(origin).then((info) => {
      if (isCurrent) {
        setSiteInfo(info)
      }
    })
    return () => {
      isCurrent = false
    }
  }, [origin])

  return siteInfo
}
