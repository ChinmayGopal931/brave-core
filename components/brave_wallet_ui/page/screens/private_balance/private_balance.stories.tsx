// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// mocks
import {
  mockShieldedBalance, //
} from '$wallet/stories/mock-data/mock-shielded-balance'

// components
import {
  WalletPageStory, //
} from '$wallet/stories/wrappers/wallet-page-story-wrapper'
import { PrivateBalance } from './private_balance'

BraveWallet.WalletShieldHandler.getRemote = () =>
  ({
    getBalance: async () => ({ balance: mockShieldedBalance }),
  }) as unknown as BraveWallet.WalletShieldHandlerRemote

export const _PrivateBalance = {
  render: () => (
    <WalletPageStory initialRoute={WalletRoutes.PrivateBalance}>
      <PrivateBalance />
    </WalletPageStory>
  ),
}

export default {
  title: 'Wallet/Desktop/Screens',
  component: PrivateBalance,
}
