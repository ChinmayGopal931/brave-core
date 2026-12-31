// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'
import type { QuoteOption } from '$wallet/page/screens/swap/constants/types'

// utils
import Amount from '$wallet/utils/amount'

// mocks
import { mockDaiToken, mockUSDCoin } from './mock-asset-options'

export const mockQuoteOption: QuoteOption = {
  fromAmount: new Amount('100'),
  toAmount: new Amount('99.5'),
  minimumToAmount: new Amount('99'),
  fromToken: mockUSDCoin,
  toToken: mockDaiToken,
  rate: new Amount('0.995'),
  impact: Amount.zero(),
  sources: [],
  steps: [],
  routing: 'flow',
  networkFee: new Amount('0.001'),
  networkFeeFiat: '$3.87',
  provider: BraveWallet.SwapProvider.kLiFi,
  tags: [],
}

/** The fee comes out of the sold tokens, so it isn't an amount of ETH. */
export const mockGaslessQuoteOption: QuoteOption = {
  ...mockQuoteOption,
  gaslessFee: '0.31 USDC',
  networkFee: new Amount('0.31'),
  provider: BraveWallet.SwapProvider.kGasless,
}
