// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render, screen } from '@testing-library/react'

// Types
import { BraveWallet } from '$wallet/constants/types'

// Constants
import { MAX_UINT256 } from '$wallet/common/constants/magics'

// Hooks
import { useWalletSiteInfo } from '$wallet/common/hooks/use_wallet_site_info'

// Utils
import { getAPIProxy } from '../../../common/async/bridge'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  mockSpenderAddress, //
} from '$wallet/stories/mock-data/mock-allowance'
import {
  mockUSDCoin, //
} from '$wallet/stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'
import {
  mockUniswapOriginInfo, //
} from '$wallet/stories/mock-data/mock-origin-info'
import {
  createMockContractCall, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { AllowSpendPanel } from './allow_spend_panel'

jest.mock('$wallet/common/hooks/use_wallet_site_info')

const renderPanel = async (amount: string) => {
  const transaction = createMockContractCall(
    { to: mockUSDCoin.contractAddress, value: '0x0', data: [] },
    {
      dappOriginInfo: mockUniswapOriginInfo,
      txType: BraveWallet.TransactionType.ERC20Approve,
      txArgs: [mockSpenderAddress, amount],
    },
  )
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount],
      networks: [mockEthMainnet],
      transactionInfos: [deserializeTransaction(transaction)],
      userAssets: [mockUSDCoin],
    },
  )
  const { jsonRpcService } = getAPIProxy()
  jsonRpcService.getCode = jest
    .fn()
    .mockImplementation(async (address: string) => ({
      bytecode: address === mockSpenderAddress ? '0x' : '0x6080',
      error: BraveWallet.ProviderError.kSuccess,
    }))
  jsonRpcService.getERC721OwnerOf = jest
    .fn()
    .mockResolvedValue({ ownerAddress: '' })
  jest.mocked(useWalletSiteInfo).mockReturnValue({
    isPopular: false,
    similarHost: 'app.uniswap.org',
    visitCount: 0,
    firstVisitTime: undefined,
  })
  render(<AllowSpendPanel />, renderComponentOptionsWithMockStore(store))
  await screen.findByText(S.BRAVE_WALLET_SAFETY_NO_CONTRACT_TITLE)
}

describe('AllowSpendPanel', () => {
  it('warns about the website, the spender, and a missing limit', async () => {
    await renderPanel(MAX_UINT256)
    for (const title of [
      S.BRAVE_WALLET_SAFETY_SIMILAR_SITE_TITLE,
      S.BRAVE_WALLET_SAFETY_NO_CONTRACT_TITLE,
      S.BRAVE_WALLET_SAFETY_NO_LIMIT_TITLE,
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument()
    }
    expect(getAPIProxy().jsonRpcService.getERC721OwnerOf).toHaveBeenCalledWith(
      mockUSDCoin.contractAddress,
      MAX_UINT256,
      mockEthMainnet.chainId,
    )
  })

  it('does not say that there is no limit if there is one', async () => {
    await renderPanel('0x1e8480')
    expect(
      screen.queryByText(S.BRAVE_WALLET_SAFETY_NO_LIMIT_TITLE),
    ).not.toBeInTheDocument()
  })
})
