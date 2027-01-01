// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// types
import type { BraveWallet } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockEthMainnet,
  mockSepolia,
} from '$wallet/stories/mock-data/mock-networks'

// components
import { AssetItemMenu } from './asset_item_menu'

const renderMenu = async (asset: BraveWallet.BlockchainToken) => {
  const store = createMockStore({}, { networks: [mockEthMainnet, mockSepolia] })
  const { jsonRpcService } = getAPIProxy()
  const { allNetworks } = await jsonRpcService.getAllNetworks()
  jest.spyOn(jsonRpcService, 'getAllNetworks').mockResolvedValue({
    allNetworks: { ...allNetworks, swapChainIds: [mockEthMainnet.chainId] },
  })
  await act(async () =>
    render(
      <MemoryRouter>
        <AssetItemMenu
          asset={asset}
          assetBalance='1'
        />
      </MemoryRouter>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
}

describe('AssetItemMenu', () => {
  it('offers to swap and bridge a token', async () => {
    await renderMenu(mockUSDCoin)
    expect(screen.getByText(S.BRAVE_WALLET_SWAP)).toBeInTheDocument()
    expect(screen.getByText(S.BRAVE_WALLET_BRIDGE)).toBeInTheDocument()
  })

  it('offers neither on a network without swaps', async () => {
    await renderMenu({ ...mockUSDCoin, chainId: mockSepolia.chainId })
    expect(screen.getByText(S.BRAVE_WALLET_SEND)).toBeInTheDocument()
    expect(screen.queryByText(S.BRAVE_WALLET_SWAP)).toBeNull()
    expect(screen.queryByText(S.BRAVE_WALLET_BRIDGE)).toBeNull()
  })
})
