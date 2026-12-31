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
import { RouteOption } from './route_option'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const renderOption = async (option: QuoteOption) => {
  const store = createMockStore({}, { networks: [mockEthMainnet] })
  const { container } = await act(async () =>
    render(
      <RouteOption
        option={option}
        isSelected={false}
        onClickOption={() => {}}
      />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return container
}

describe('RouteOption', () => {
  it('shows what a swap without ETH costs in the sold token', async () => {
    const container = await renderOption(mockGaslessQuoteOption)
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_GASLESS_ROUTE_LABEL} ETH0.31 USDC`,
    )
    expect(container).not.toHaveTextContent('$3.87')
  })

  it('shows the network fee of other swaps', async () => {
    const container = await renderOption(mockQuoteOption)
    expect(container).toHaveTextContent('$3.87')
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_GASLESS_ROUTE_LABEL)
  })
})
