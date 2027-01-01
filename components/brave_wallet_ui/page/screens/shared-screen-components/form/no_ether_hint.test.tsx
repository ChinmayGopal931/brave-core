// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { createMemoryHistory } from 'history'
import { Router } from 'react-router'
import { act, render } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { isGaslessSwapEnabled } from '$wallet/utils/feature_utils'
import { clickButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'

// components
import { NoEtherHint } from './no_ether_hint'

jest.mock('$wallet/utils/feature_utils')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const renderHint = async (canSwap: boolean, usdc = mockUSDCoin) => {
  jest.mocked(isGaslessSwapEnabled).mockReturnValue(canSwap)
  const history = createMemoryHistory()
  const { container } = await act(async () =>
    render(
      <Router history={history}>
        <NoEtherHint
          account={mockAccount}
          usdc={usdc}
        />
      </Router>,
      renderComponentOptionsWithMockStore(
        createMockStore({}, { networks: [mockEthMainnet] }),
      ),
    ),
  )
  return { container, history }
}

describe('NoEtherHint', () => {
  it('opens a swap from USDC to ETH', async () => {
    const { history } = await renderHint(true)
    await clickButton(S.BRAVE_WALLET_SWAP)
    const params = new URLSearchParams(history.location.search)
    expect(params.get('fromToken')).toBe(mockUSDCoin.contractAddress)
    expect(params.get('toToken')).toBe('ETH')
    expect(params.has('toZcashTokenType')).toBe(false)
    expect(params.get('toAccountId')).toBe(mockAccount.accountId.uniqueKey)
  })

  it('has no button if swaps need ETH', async () => {
    const { container } = await renderHint(false)
    expect(container.querySelector('leo-button')).toBeNull()
  })

  it('has no button for test money', async () => {
    const { container } = await renderHint(true, {
      ...mockUSDCoin,
      chainId: BraveWallet.SEPOLIA_CHAIN_ID,
    })
    expect(container.querySelector('leo-button')).toBeNull()
  })
})
