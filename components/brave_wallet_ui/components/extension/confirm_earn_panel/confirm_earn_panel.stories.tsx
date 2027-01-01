// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Options
import { getEarnOption } from '$wallet/options/earn_options'

// Utils
import { getDepositCall } from '$wallet/utils/earn_transaction_utils'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'

// Mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  createMockContractCall, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { ConfirmEarnPanel } from './confirm_earn_panel'
import {
  WalletPanelStory, //
} from '$wallet/stories/wrappers/wallet-panel-story-wrapper'

// 100 USDC
const depositTransaction = createMockContractCall(
  getDepositCall(getEarnOption('usdc'), '100000000', mockAccount.address),
)

export const _ConfirmEarnPanel = {
  render: () => <ConfirmEarnPanel />,
}

export default {
  title: 'Wallet/Panel/Panels/Confirm Earn Panel',
  component: ConfirmEarnPanel,
  parameters: {
    layout: 'centered',
  },
  decorators: [
    (Story: any) => (
      <WalletPanelStory
        uiStateOverride={{
          selectedPendingTransactionId: depositTransaction.id,
        }}
        walletApiDataOverrides={{
          transactionInfos: [deserializeTransaction(depositTransaction)],
        }}
      >
        <Story />
      </WalletPanelStory>
    ),
  ],
}
