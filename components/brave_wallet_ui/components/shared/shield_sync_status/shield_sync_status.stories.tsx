// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Mocks
import { mockZecAccount } from '$wallet/common/constants/mocks'

// Components
import { ShieldSyncStatus } from './shield_sync_status'
import {
  WalletPageStory, //
} from '$wallet/stories/wrappers/wallet-page-story-wrapper'

export const FewNewBlocks = {
  args: { chainTipStatus: { latestScannedBlock: 1000, chainTip: 1005 } },
}

export const OutOfSync = {
  args: { chainTipStatus: { latestScannedBlock: 1000, chainTip: 3000 } },
}

export const PendingBalance = {
  args: {
    chainTipStatus: { latestScannedBlock: 1000, chainTip: 1000 },
    pendingBalance: '1.5 ZEC pending',
  },
}

export default {
  title: 'Wallet/Desktop/Components/Shield Sync Status',
  component: ShieldSyncStatus,
  args: { account: mockZecAccount },
  decorators: [
    (Story: any) => (
      <WalletPageStory>
        <Story />
      </WalletPageStory>
    ),
  ],
}
