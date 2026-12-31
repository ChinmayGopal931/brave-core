// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'
import { GaslessSwap } from '$wallet/page/screens/swap/constants/types'

// mocks
import { mockDaiToken, mockUSDCoin } from './mock-asset-options'
import { mockEthMainnet } from './mock-networks'

export const createMockGaslessSwap = (secondsUntilDeadline = 600) =>
  ({
    network: mockEthMainnet,
    fromToken: mockUSDCoin,
    toToken: mockDaiToken,
    params: {},
    route: {
      id: 'route',
      provider: BraveWallet.SwapProvider.kGasless,
      destinationAmount: '12344500000000000000000',
    },
    order: {
      sellAmount: '12345678901',
      minBuyAmount: '12222123456789123456789',
      networkFee: '310000',
      swapFee: '210000',
      recipient: '0x1111111111111111111111111111111111111111',
      deadline: `${Math.floor(Date.now() / 1000) + secondsUntilDeadline}`,
    },
  }) as GaslessSwap
