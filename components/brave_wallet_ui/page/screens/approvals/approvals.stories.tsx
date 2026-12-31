// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { WalletRoutes } from '$wallet/constants/types'

// mocks
import { mockAllowance } from '$wallet/stories/mock-data/mock-allowance'

// components
import {
  WalletPageStory, //
} from '$wallet/stories/wrappers/wallet-page-story-wrapper'
import { Approvals } from './approvals'

export const _Approvals = {
  render: () => (
    <WalletPageStory
      apiOverrides={{ allowances: [mockAllowance] }}
      initialRoute={WalletRoutes.Approvals}
    >
      <Approvals />
    </WalletPageStory>
  ),
}

export default {
  title: 'Wallet/Desktop/Screens',
  component: Approvals,
}
