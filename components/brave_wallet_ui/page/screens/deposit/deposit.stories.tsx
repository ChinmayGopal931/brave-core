// Copyright (c) 2022 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet } from '../../../constants/types'

import WalletPageStory from '../../../stories/wrappers/wallet-page-story-wrapper'
import { Deposit } from './deposit'
import { StealthReceive } from './components/stealth_receive/stealth_receive'

export const _Deposit = {
  render: () => {
    return (
      <WalletPageStory>
        <Deposit />
      </WalletPageStory>
    )
  },
  name: 'Deposit Funds Screen',
}

export const _StealthReceive = {
  render: () => (
    <WalletPageStory>
      <StealthReceive
        chainId={BraveWallet.MAINNET_CHAIN_ID}
        walletKey='demo'
      />
    </WalletPageStory>
  ),
  name: 'Receive with a stealth ID',
}

export default {
  title: 'Wallet/Desktop/Screens',
  component: Deposit,
}
