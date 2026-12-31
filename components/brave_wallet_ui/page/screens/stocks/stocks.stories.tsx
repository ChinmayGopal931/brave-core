// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { WalletRoutes } from '$wallet/constants/types'

// mocks
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'

// components
import {
  WalletPageStory, //
} from '$wallet/stories/wrappers/wallet-page-story-wrapper'
import { Stocks } from './stocks'

const TESLA = {
  ...mockUSDCoin,
  coingeckoId: 'tesla-xstock',
  name: 'Tesla xStock',
  symbol: 'TSLAx',
}

export const _Stocks = {
  render: () => (
    <WalletPageStory
      apiOverrides={{ blockchainTokens: [TESLA] }}
      initialRoute={WalletRoutes.Stocks}
    >
      <Stocks />
    </WalletPageStory>
  ),
}

export default {
  title: 'Wallet/Desktop/Screens',
  component: Stocks,
}
