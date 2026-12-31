// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import { loadTimeData } from '$web-common/loadTimeData'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'

// components
import { TransactionPreview } from './transaction_preview'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const { EvmSimulationAssetKind, EvmSimulationApprovalKind, ProviderError } =
  BraveWallet

const SPENDER = '0x2222222222222222222222222222222222222222'
const FAKE_TOKEN = '0x3333333333333333333333333333333333333333'
const MAX_UINT256 = '0x' + 'f'.repeat(64)

const usdc = { ...mockUSDCoin, chainId: mockEthMainnet.chainId }

const change = (
  props: Partial<BraveWallet.EvmSimulationBalanceChange>,
): BraveWallet.EvmSimulationBalanceChange => ({
  kind: EvmSimulationAssetKind.kNative,
  contractAddress: '',
  tokenId: '',
  amount: '0x0',
  isIncoming: false,
  ...props,
})

const approval = (
  props: Partial<BraveWallet.EvmSimulationApproval>,
): BraveWallet.EvmSimulationApproval => ({
  kind: EvmSimulationApprovalKind.kErc20,
  contractAddress: usdc.contractAddress,
  spender: SPENDER,
  tokenId: '',
  amount: '0x0',
  approved: false,
  ...props,
})

const renderPreview = async (
  result: Partial<BraveWallet.EvmSimulationResult> | null,
  fromAccountId = mockAccount.accountId,
  error = result ? ProviderError.kSuccess : ProviderError.kMethodNotFound,
) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      networks: [mockEthMainnet],
      blockchainTokens: [usdc],
      userAssets: [usdc],
    },
  )
  const simulate = jest.fn().mockResolvedValue({
    result: result && {
      success: true,
      revertReason: '',
      balanceChanges: [],
      approvals: [],
      ...result,
    },
    error,
    errorMessage: '',
  })
  getAPIProxy().simulationService.simulateEvmTransaction = simulate
  const { container } = await act(async () =>
    render(
      <TransactionPreview
        transaction={{
          id: 'tx',
          chainId: mockEthMainnet.chainId,
          fromAccountId,
        }}
      />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return { container, simulate }
}

describe('TransactionPreview', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('shows what leaves the wallet before what arrives', async () => {
    const { container, simulate } = await renderPreview({
      balanceChanges: [
        change({
          kind: EvmSimulationAssetKind.kErc20,
          contractAddress: usdc.contractAddress,
          amount: '0x' + (3_000_000_000).toString(16),
          isIncoming: true,
        }),
        change({ amount: '1500000000000000000' }),
      ],
    })
    expect(simulate).toHaveBeenCalledWith('tx')
    expect(container.textContent).toMatch(
      new RegExp(`\u22121\\.5 ETH.*\\+3,000 ${usdc.symbol}`),
    )
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_UNKNOWN_TOKEN,
    )
  })

  it('knows what a deposit on the Earn page gives', async () => {
    const { container } = await renderPreview({
      balanceChanges: [
        change({
          kind: EvmSimulationAssetKind.kErc20,
          contractAddress: getEarnOption('usdc').receipt!.address,
          amount: '0x' + (30_000_000).toString(16),
          isIncoming: true,
        }),
      ],
    })
    expect(container).toHaveTextContent('+30 aUSDC')
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_UNKNOWN_TOKEN,
    )
  })

  it('warns about a token that is not in the lists', async () => {
    const { container } = await renderPreview({
      balanceChanges: [
        change({
          kind: EvmSimulationAssetKind.kErc20,
          contractAddress: FAKE_TOKEN,
          amount: '0x1',
          isIncoming: true,
        }),
      ],
    })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_UNKNOWN_TOKEN,
    )
  })

  it.each([
    ['limited', { amount: '0xf4240' }, '1 USDC', true],
    [
      'unlimited',
      { amount: MAX_UINT256 },
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_ALL_OF_TOKEN,
      true,
    ],
    [
      'for a collection',
      { kind: EvmSimulationApprovalKind.kApprovalForAll, approved: true },
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_ALL_OF_TOKEN,
      true,
    ],
    ['revoked', {}, 'USDC', false],
    [
      'revoked for a collection',
      { kind: EvmSimulationApprovalKind.kApprovalForAll },
      'USDC',
      false,
    ],
  ])('shows an approval: %s', async (_name, props, value, canSpend) => {
    const { container } = await renderPreview({
      approvals: [approval(props)],
    })
    expect(container).toHaveTextContent(value)
    expect(container).toHaveTextContent(
      canSpend
        ? S.BRAVE_WALLET_TRANSACTION_PREVIEW_CAN_SPEND
        : S.BRAVE_WALLET_TRANSACTION_PREVIEW_NO_LONGER_SPENDS,
    )
  })

  it('says if nothing changes', async () => {
    const { container } = await renderPreview({})
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_NO_CHANGES,
    )
  })

  it('warns if the transaction would fail', async () => {
    const { container } = await renderPreview({
      success: false,
      revertReason: 'x'.repeat(500),
    })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_FAILS,
    )
    expect(container).not.toHaveTextContent('x'.repeat(121))
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_NO_CHANGES,
    )
  })

  it('never values a partial result after a failed probe', async () => {
    const { container } = await renderPreview(
      {
        balanceChanges: [change({ amount: '0x1' })],
      },
      mockAccount.accountId,
      ProviderError.kParsingError,
    )
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_UNAVAILABLE,
    )
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_NO_CHANGES,
    )
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_ESTIMATE,
    )
  })

  it('does not hide that it knows nothing', async () => {
    const { container } = await renderPreview(null)
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_UNAVAILABLE,
    )
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_PREVIEW_NO_CHANGES,
    )
  })

  it('stays away from other coins, and if it is turned off', async () => {
    const solana = await renderPreview({}, mockSolanaAccount.accountId)
    expect(solana.container).toBeEmptyDOMElement()
    expect(solana.simulate).not.toHaveBeenCalled()

    jest.spyOn(loadTimeData, 'getBoolean').mockReturnValue(false)
    const { container, simulate } = await renderPreview({})
    expect(container).toBeEmptyDOMElement()
    expect(simulate).not.toHaveBeenCalled()
  })
})
