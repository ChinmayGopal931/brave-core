// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render } from '@testing-library/react'

// Types
import type { QuoteOption } from '$wallet/page/screens/swap/constants/types'

// Utils
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'
import {
  mockGaslessQuoteOption,
  mockQuoteOption,
} from '$wallet/stories/mock-data/mock-quote-option'

// Components
import { QuoteInfo } from './quote-info'

const renderQuote = async (option: QuoteOption) => {
  const store = createMockStore({}, { networks: [mockEthMainnet] })
  const { container } = await act(async () =>
    render(
      <QuoteInfo
        fromToken={option.fromToken}
        toToken={option.toToken}
        isBridge={false}
        slippageTolerance='0.5'
        quoteOptions={[option]}
        selectedQuoteOptionId={undefined}
        onSelectQuoteOption={() => {}}
        onChangeRecipient={() => {}}
        onChangeSlippageTolerance={() => {}}
      />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return container
}

describe('QuoteInfo', () => {
  it.each([
    [
      'a swap without ETH in the sold token',
      mockGaslessQuoteOption,
      '0.31 USDC',
    ],
    ['other swaps in ETH', mockQuoteOption, '0.001 ETH'],
  ])('shows the network fee of %s', async (_, option, fee) => {
    const container = await renderQuote(option)
    const text = `${S.BRAVE_SWAP_NETWORK_FEE}${fee}`
    expect(container).toHaveTextContent(text)

    // Shows the details.
    const buttons = container.querySelectorAll('button')
    await act(async () => buttons[buttons.length - 1].click())
    expect(container).toHaveTextContent(S.BRAVE_WALLET_EXCHANGE_RATE)
    expect(container).toHaveTextContent(text)
  })
})
