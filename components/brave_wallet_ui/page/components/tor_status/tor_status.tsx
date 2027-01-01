// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { useHistory } from 'react-router'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// selectors
import { WalletSelectors } from '$wallet/common/selectors'

// hooks
import { useSafeWalletSelector } from '$wallet/common/hooks/use-safe-selector'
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

/** Shows that the wallet uses Tor. Opens a page that can turn it off. */
export const TorStatus = () => {
  // routing
  const history = useHistory()

  // redux
  const isWalletLocked = useSafeWalletSelector(WalletSelectors.isWalletLocked)

  // hooks
  const { torStatus, isLockdownModeOn } = useWalletTorStatus()

  // render
  if (!isTorOn(torStatus)) {
    return null
  }

  return (
    <TorButton
      onClick={() =>
        isWalletLocked
          ? openWalletSettings()
          : history.push(WalletRoutes.Privacy)
      }
    >
      <TorIcon name={isLockdownModeOn ? 'lock' : 'product-tor'} />
      {isLockdownModeOn
        ? getLocale(S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE)
        : 'Tor'}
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
