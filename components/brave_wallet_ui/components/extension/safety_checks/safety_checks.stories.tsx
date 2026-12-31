// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Types
import { BraveWallet } from '$wallet/constants/types'

// Constants
import {
  MAINNET_USDC_CONTRACT_ADDRESS,
  MAX_UINT256,
} from '$wallet/common/constants/magics'

// Mocks
import {
  mockSpenderAddress, //
} from '$wallet/stories/mock-data/mock-allowance'
import {
  mockUniswapOriginInfo, //
} from '$wallet/stories/mock-data/mock-origin-info'
import {
  createMockContractCall, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import {
  SiteSafetyChecks,
  SpenderSafetyChecks,
  TransactionSafetyChecks,
} from './safety_checks'
import {
  WalletPanelStory, //
} from '$wallet/stories/wrappers/wallet-panel-story-wrapper'

BraveWallet.WalletSiteHandler.getRemote = () =>
  ({
    getSiteInfo: async () => ({
      siteInfo: {
        isPopular: false,
        similarHost: 'app.uniswap.org',
        visitCount: 1,
        firstVisitTime: null,
      },
    }),
  }) as unknown as BraveWallet.WalletSiteHandlerRemote

export const SimilarSite = {
  render: () => <SiteSafetyChecks originInfo={mockUniswapOriginInfo} />,
}

export const NewContract = {
  render: () => (
    <TransactionSafetyChecks
      transaction={createMockContractCall({
        to: mockSpenderAddress,
        value: '0x0',
        data: [],
      })}
      ownAccountName={undefined}
    />
  ),
}

export const UnlimitedSpender = {
  render: () => (
    <SpenderSafetyChecks
      spender={mockSpenderAddress}
      chainId={BraveWallet.MAINNET_CHAIN_ID}
      tokenAddress={MAINNET_USDC_CONTRACT_ADDRESS}
      allowance={MAX_UINT256}
    />
  ),
}

export default {
  title: 'Wallet/Panel/Components/Safety Checks',
  component: TransactionSafetyChecks,
  decorators: [
    (Story: any) => (
      <WalletPanelStory>
        <Story />
      </WalletPanelStory>
    ),
  ],
}
