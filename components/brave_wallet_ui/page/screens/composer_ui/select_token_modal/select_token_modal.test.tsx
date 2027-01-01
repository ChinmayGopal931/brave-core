// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { render, screen, waitFor } from '@testing-library/react'

// types
import { SendPageTabHashes } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../../common/async/bridge'
import {
  createEmptyTokenBalancesRegistry,
  setBalance,
} from '$wallet/utils/balance-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  mockBasicAttentionToken,
  mockBinanceCoinErc20Token,
  mockUSDCoin,
  mockZrxErc20Token,
} from '$wallet/stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'

// components
import { SelectTokenModal } from './select_token_modal'

// Without a layout, the list has no height and shows nothing.
jest.mock('react-virtualized-auto-sizer', () => ({
  __esModule: true,
  default: ({
    children,
  }: {
    children: (size: { width: number; height: number }) => React.ReactNode
  }) => children({ width: 500, height: 1000 }),
}))

const tokenWithoutPrice = mockZrxErc20Token
const balances = [
  [mockBinanceCoinErc20Token, '0'],
  [tokenWithoutPrice, '5'],
  [mockBasicAttentionToken, '1'],
  [mockUSDCoin, '20000000'],
] as const

const renderSwapModal = async () => {
  const tokenBalanceRegistry = createEmptyTokenBalancesRegistry()
  for (const [token, balance] of balances) {
    setBalance({
      accountId: mockAccount.accountId,
      balance,
      chainId: token.chainId,
      coinType: token.coin,
      contractAddress: token.contractAddress,
      tokenBalancesRegistry: tokenBalanceRegistry,
      tokenId: token.tokenId,
      zcashTokenType: token.zcashTokenType,
    })
  }
  const store = createMockStore(
    {
      walletStateOverride: {
        hasInitialized: true,
        isWalletCreated: true,
        isWalletLocked: false,
      },
    },
    {
      accountInfos: [mockAccount],
      isWalletCreated: true,
      networks: [mockEthMainnet],
      tokenBalanceRegistry,
      userAssets: balances.map(([token]) => token),
    },
  )
  const { assetRatioService, jsonRpcService } = getAPIProxy()
  const { allNetworks } = await jsonRpcService.getAllNetworks()
  jest.spyOn(jsonRpcService, 'getAllNetworks').mockResolvedValue({
    allNetworks: { ...allNetworks, swapChainIds: [mockEthMainnet.chainId] },
  })
  const { getPrice } = assetRatioService
  assetRatioService.getPrice = (requests, vsCurrency) =>
    getPrice(
      requests.filter(
        ({ address }) => address !== tokenWithoutPrice.contractAddress,
      ),
      vsCurrency,
    )
  render(
    <MemoryRouter>
      <SelectTokenModal
        modalType='swap'
        selectingFromOrTo='from'
        selectedSendOption={SendPageTabHashes.token}
        onSelectAsset={jest.fn()}
        onClose={jest.fn()}
      />
    </MemoryRouter>,
    renderComponentOptionsWithMockStore(store),
  )
}

const getTextsInOrder = (texts: string[]) =>
  screen
    .queryAllByText((text) => texts.includes(text))
    .map(({ textContent }) => textContent)

describe('SelectTokenModal', () => {
  beforeEach(() => localStorage.clear())

  it('lists what the user owns first, the most valuable on top', async () => {
    await renderSwapModal()
    const rows = [
      S.BRAVE_WALLET_OWNED,
      mockUSDCoin.name,
      mockBasicAttentionToken.name,
      tokenWithoutPrice.name,
      S.BRAVE_WALLET_NOT_OWNED,
      mockBinanceCoinErc20Token.name,
    ]
    await waitFor(() => expect(getTextsInOrder(rows)).toEqual(rows))
  })
})
