// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'

// types
import { WalletRoutes } from '$wallet/constants/types'

// components
import {
  WalletPageStory, //
} from '$wallet/stories/wrappers/wallet-page-story-wrapper'
import { Earn } from './earn'

export const _Earn = {
  render: () => (
    <WalletPageStory initialRoute={WalletRoutes.Earn}>
      <Earn />
    </WalletPageStory>
  ),
}

export default {
  title: 'Wallet/Desktop/Screens',
  component: Earn,
}
