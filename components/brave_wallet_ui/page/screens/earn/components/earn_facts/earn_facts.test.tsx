// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render, screen } from '@testing-library/react'

// types
import type { EarnRate } from '$wallet/utils/earn_rate_utils'

// options
import { EarnOptionId, getEarnOption } from '$wallet/options/earn_options'

// mocks
import { mockStaking } from '$wallet/stories/mock-data/mock-earn'

// components
import { EarnFacts } from './earn_facts'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const renderFacts = (optionId: EarnOptionId, rate?: EarnRate) =>
  render(
    <EarnFacts
      option={getEarnOption(optionId)}
      rate={rate}
    />,
  )

describe('EarnFacts', () => {
  it.each([
    [
      'usdc',
      { cash: '1234567000000' },
      `${S.BRAVE_WALLET_EARN_AAVE_CASH} 1,234,567 USDC`,
    ],
    [
      'eth',
      { waitingSeconds: 432000 },
      `${S.BRAVE_WALLET_EARN_LIDO_QUEUE} 5 days`,
    ],
    [
      'sol',
      { staking: mockStaking },
      `${S.BRAVE_WALLET_EARN_SOLANA_NEXT_ROUND} 2 hours`,
    ],
  ] as const)(
    'tells how fast %s would come back today, if known',
    (optionId, rate, text) => {
      const { unmount } = renderFacts(optionId, rate)
      expect(screen.getByText(text)).toBeInTheDocument()
      unmount()

      const { container } = renderFacts(optionId, {})
      expect(container).not.toHaveTextContent(text.split(' ')[0])
    },
  )

  it('tells that DAI comes back as USDS', () => {
    const { unmount } = renderFacts('dai')
    expect(
      screen.getByText(S.BRAVE_WALLET_EARN_SKY_EXIT_FOR_DAI),
    ).toBeInTheDocument()
    unmount()

    renderFacts('usds')
    expect(screen.getByText(S.BRAVE_WALLET_EARN_SKY_EXIT)).toBeInTheDocument()
  })
})
