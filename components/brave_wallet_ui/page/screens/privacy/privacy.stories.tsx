// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'

// components
import {
  WalletPageStory, //
} from '$wallet/stories/wrappers/wallet-page-story-wrapper'
import { Privacy } from './privacy'

BraveWallet.WalletPrivacyHandler.getRemote = () =>
  ({
    getServerLogs: async () => ({
      logs: [
        {
          host: 'ethereum-mainnet.wallet.brave.com',
          usedTor: false,
          requestCount: 12,
          lastRequestTime: { msec: 0 },
          accounts: [mockAccount.accountId.uniqueKey],
        },
      ],
    }),
  }) as unknown as BraveWallet.WalletPrivacyHandlerRemote

export const _Privacy = {
  render: () => (
    <WalletPageStory initialRoute={WalletRoutes.Privacy}>
      <Privacy />
    </WalletPageStory>
  ),
}

export default {
  title: 'Wallet/Desktop/Screens',
  component: Privacy,
}
