// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Types
import { BraveWallet } from '$wallet/constants/types'

// Utils
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'

// Mocks
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'
import {
  createMockContractCall, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { ConfirmRevokePanel } from './confirm_revoke_panel'
import {
  WalletPanelStory, //
} from '$wallet/stories/wrappers/wallet-panel-story-wrapper'

const revokeTransaction = createMockContractCall(
  { to: mockUSDCoin.contractAddress, value: '0x0', data: [] },
  {
    txArgs: ['0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', '0x0'],
    txType: BraveWallet.TransactionType.ERC20Approve,
  },
)

export const _ConfirmRevokePanel = {
  render: () => <ConfirmRevokePanel />,
}

export default {
  title: 'Wallet/Panel/Panels/Confirm Revoke Panel',
  component: ConfirmRevokePanel,
  parameters: {
    layout: 'centered',
  },
  decorators: [
    (Story: any) => (
      <WalletPanelStory
        uiStateOverride={{ selectedPendingTransactionId: revokeTransaction.id }}
        walletApiDataOverrides={{
          transactionInfos: [deserializeTransaction(revokeTransaction)],
        }}
      >
        <Story />
      </WalletPanelStory>
    ),
  ],
}
