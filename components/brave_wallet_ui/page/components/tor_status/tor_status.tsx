// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  useWalletTorStatus, //
} from '$wallet/common/hooks/use_wallet_tor_status'

// utils
import { getLocale } from '$web-common/locale'
import { isTorOn } from '$wallet/utils/privacy_utils'
import { openWalletSettings } from '$wallet/utils/routes-utils'

// styles
import { StatusDot, TorButton, TorIcon } from './tor_status.style'

const { WalletTorStatus } = BraveWallet

/** Shows that the wallet uses Tor. Opens the settings to turn it off. */
export const TorStatus = () => {
  // hooks
  const torStatus = useWalletTorStatus()

  // render
  if (!isTorOn(torStatus)) {
    return null
  }

  return (
    <TorButton onClick={openWalletSettings}>
      <TorIcon name='product-tor' />
      Tor
      <StatusDot isConnected={torStatus === WalletTorStatus.kConnected} />
      {getLocale(
        torStatus === WalletTorStatus.kConnected
          ? S.BRAVE_WALLET_PANEL_CONNECTED
          : torStatus === WalletTorStatus.kBlocked
            ? S.BRAVE_WALLET_PANEL_BLOCKED
            : S.BRAVE_WALLET_PRIVACY_CONNECTING,
      )}
    </TorButton>
  )
}
