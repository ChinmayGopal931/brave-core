// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { getLocale } from '$web-common/locale'
import { isTorOn } from '$wallet/utils/privacy_utils'

// components
import {
  CreateAccountIcon, //
} from '$wallet/components/shared/create-account-icon/create-account-icon'

// styles
import { Text } from '$wallet/components/shared/style'
import { ListRow } from '$wallet/page/screens/shared-screen-components/list/list.style'
import { AccountStatus, IpAddress } from '../../privacy.style'

interface Props {
  account: BraveWallet.AccountInfo
  torStatus: BraveWallet.WalletTorStatus
  /** Null if the server that tells it didn't answer. */
  ipAddress?: string | null
}

const getStatusText = ({ ipAddress, torStatus }: Props) => {
  if (!isTorOn(torStatus)) {
    return S.BRAVE_WALLET_PRIVACY_YOUR_IP_ADDRESS
  }
  return ipAddress === null
    || torStatus === BraveWallet.WalletTorStatus.kBlocked
    ? S.BRAVE_WALLET_PRIVACY_NO_ANSWER
    : S.BRAVE_WALLET_PRIVACY_CONNECTING
}

/** Shows which IP address servers see in requests about an account. */
export const AccountItem = (props: Props) => {
  const { account, ipAddress } = props

  return (
    <ListRow>
      <CreateAccountIcon
        account={account}
        size='medium'
        round
      />
      <Text
        variant='default.semibold'
        textColor='primary'
        textAlign='left'
      >
        {account.name}
      </Text>
      <AccountStatus>
        {ipAddress ? (
          <IpAddress>{ipAddress}</IpAddress>
        ) : (
          <Text
            variant='default.regular'
            textColor='tertiary'
          >
            {getLocale(getStatusText(props))}
          </Text>
        )}
      </AccountStatus>
    </ListRow>
  )
}
