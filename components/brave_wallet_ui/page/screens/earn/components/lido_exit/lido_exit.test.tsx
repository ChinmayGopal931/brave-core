// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { Router } from 'react-router'
import { createMemoryHistory } from 'history'
import { act, render } from '@testing-library/react'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
import { clickButton, getButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount, mockEthAccount } from '$wallet/common/constants/mocks'
import {
  mockERC20Token, //
} from '$wallet/stories/mock-data/mock-asset-options'
import { createMockEarnBalance } from '$wallet/stories/mock-data/mock-earn'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'

// components
import { LidoExit } from './lido_exit'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const ETH = getEarnOption('eth')

const STETH: BraveWallet.BlockchainToken = {
  ...mockERC20Token,
  chainId: ETH.chainId,
  contractAddress: ETH.receipt!.address,
}

const renderExit = async (blockchainTokens: BraveWallet.BlockchainToken[]) => {
  const history = createMemoryHistory()
  await act(async () =>
    render(
      <Router history={history}>
        <LidoExit
          option={ETH}
          balances={[
            createMockEarnBalance('eth', { deposited: '1' }),
            createMockEarnBalance('eth', {
              accountId: mockEthAccount.accountId,
              deposited: '2',
            }),
          ]}
        />
      </Router>,
      renderComponentOptionsWithMockStore(
        createMockStore(
          {},
          {
            accountInfos: [mockAccount, mockEthAccount],
            blockchainTokens,
            networks: [mockEthMainnet],
          },
        ),
      ),
    ),
  )
  return history
}

describe('LidoExit', () => {
  it('swaps stETH for ETH in the account that has most of it', async () => {
    const history = await renderExit([mockERC20Token, STETH])
    await clickButton(S.BRAVE_WALLET_SWAP)
    expect(history.location.pathname).toBe(WalletRoutes.Swap)
    expect(
      Object.fromEntries(new URLSearchParams(history.location.search)),
    ).toEqual({
      fromChainId: ETH.chainId,
      fromToken: STETH.contractAddress,
      fromAccountId: mockEthAccount.accountId.uniqueKey,
      toChainId: ETH.chainId,
      toToken: 'ETH',
      toAccountId: mockEthAccount.accountId.uniqueKey,
    })
  })

  it("can't swap a token that the wallet doesn't know", async () => {
    await renderExit([mockERC20Token])
    expect(getButton(S.BRAVE_WALLET_SWAP)).toBeDisabled()
  })

  it('leads to the page of Lido that pays the full amount', async () => {
    const createTab = jest.spyOn(chrome.tabs, 'create').mockImplementation()
    await renderExit([])
    await clickButton(`${S.BRAVE_WALLET_EARN_OPEN_PLACE} Lido`)
    expect(createTab).toHaveBeenCalledWith(
      { url: 'https://stake.lido.fi/withdrawals/request' },
      expect.anything(),
    )
  })
})
