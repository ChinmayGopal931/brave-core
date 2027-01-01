// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// Mocks
import {
  createMockGaslessSwap, //
} from '$wallet/stories/mock-data/mock-gasless-swap'

// Components
import { GaslessSwapReview } from './gasless_swap_review'
import {
  WalletPageStory, //
} from '$wallet/stories/wrappers/wallet-page-story-wrapper'

export const _GaslessSwapReview = {
  args: { swap: createMockGaslessSwap() },
}

export default {
  title: 'Wallet/Desktop/Components/Gasless Swap Review',
  component: GaslessSwapReview,
  decorators: [
    (Story: any) => (
      <WalletPageStory>
        <Story />
      </WalletPageStory>
    ),
  ],
}
