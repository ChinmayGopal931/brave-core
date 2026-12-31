// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Utils
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'

// Mocks
import {
  mockShieldDepositTransaction, //
} from '$wallet/stories/mock-data/mock-shielded-balance'

// Components
import { ConfirmShieldPanel } from './confirm_shield_panel'
import {
  WalletPanelStory, //
} from '$wallet/stories/wrappers/wallet-panel-story-wrapper'

export const _ConfirmShieldPanel = {
  render: () => <ConfirmShieldPanel />,
}

export default {
  title: 'Wallet/Panel/Panels/Confirm Shield Panel',
  component: ConfirmShieldPanel,
  parameters: {
    layout: 'centered',
  },
  decorators: [
    (Story: any) => (
      <WalletPanelStory
        uiStateOverride={{
          selectedPendingTransactionId: mockShieldDepositTransaction.id,
        }}
        walletApiDataOverrides={{
          transactionInfos: [
            deserializeTransaction(mockShieldDepositTransaction),
          ],
        }}
      >
        <Story />
      </WalletPanelStory>
    ),
  ],
}
