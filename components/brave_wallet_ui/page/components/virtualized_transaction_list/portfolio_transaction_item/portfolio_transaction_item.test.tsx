// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render } from '@testing-library/react'

// types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
import {
  getDepositCall,
  getWithdrawCall,
} from '$wallet/utils/earn_transaction_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import {
  mockMoonCatNFT,
  mockUSDCoin,
} from '$wallet/stories/mock-data/mock-asset-options'
import { mockUniswapOriginInfo } from '$wallet/stories/mock-data/mock-origin-info'
import {
  mockShieldDepositTransaction, //
} from '$wallet/stories/mock-data/mock-shielded-balance'
import {
  createMockContractCall,
  createMockStakeTransaction,
} from '$wallet/stories/mock-data/mock-transaction-info'

// components
import { PortfolioTransactionItem } from './portfolio_transaction_item'

const SPENDER = '0x1111111111111111111111111111111111111111'
const USDC_OPTION = getEarnOption('usdc')
const USDC = { ...mockUSDCoin, contractAddress: USDC_OPTION.assetAddress }

const makeUsdcApproval = (
  amount: string,
  dappOriginInfo?: BraveWallet.OriginInfo,
) =>
  createMockContractCall(
    { to: USDC.contractAddress, value: '0x0', data: [] },
    {
      dappOriginInfo,
      txArgs: [SPENDER, amount],
      txType: BraveWallet.TransactionType.ERC20Approve,
    },
  )

const renderRow = async (transaction: SerializableTransactionInfo) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      userAssets: [USDC, mockMoonCatNFT],
    },
  )
  const { container } = await act(async () =>
    render(
      <PortfolioTransactionItem transaction={transaction} />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return container
}

const getRowText = async (transaction: SerializableTransactionInfo) =>
  (await renderRow(transaction)).textContent

describe('PortfolioTransactionItem', () => {
  it('shows a deposit that earns', async () => {
    const text = await getRowText(
      createMockContractCall(
        getDepositCall(USDC_OPTION, '5000000', mockAccount.address),
      ),
    )
    expect(text).toContain(
      `${S.BRAVE_WALLET_EARN_SAVED} ${S.BRAVE_WALLET_FROM}${mockAccount.name}`,
    )
    expect(text).toContain('-5 USDC')
  })

  it('shows a deposit into the private balance', async () => {
    const text = await getRowText(mockShieldDepositTransaction)
    expect(text).toContain(
      `${S.BRAVE_WALLET_SHIELDED} ${S.BRAVE_WALLET_FROM}${mockAccount.name}`,
    )
    expect(text).toContain('-100 USDC')
  })

  it('shows what happens with a stake', async () => {
    const { SolanaStakeInstruction } = BraveWallet
    const deposit = await getRowText(
      createMockStakeTransaction(SolanaStakeInstruction.kDelegateStake),
    )
    expect(deposit).toContain(
      `${S.BRAVE_WALLET_EARN_STAKED} ${S.BRAVE_WALLET_FROM}${mockSolanaAccount.name}`,
    )
    expect(deposit).toContain('SolanaSOL-3.00228 SOL')

    const stop = await getRowText(
      createMockStakeTransaction(SolanaStakeInstruction.kDeactivate),
    )
    expect(stop).toContain(S.BRAVE_WALLET_EARN_STOPPED_STAKING)
    expect(stop).not.toMatch(/\d SOL/)
  })

  it.each([
    ['5000000', '+5 USDC'],
    [undefined, ''],
  ])('shows a withdrawal of %s', async (amount, shownAmount) => {
    const text = await getRowText(
      createMockContractCall(
        getWithdrawCall(USDC_OPTION, amount, mockAccount.address, '5000000'),
      ),
    )
    expect(text).toContain(
      `${S.BRAVE_WALLET_EARN_TOOK_OUT} ${S.BRAVE_WALLET_SWAP_TO}${mockAccount.name}`,
    )
    expect(text?.match(/[+-]\d+ USDC/)?.[0] ?? '').toBe(shownAmount)
  })

  it('shows no amount of an NFT', async () => {
    const text = await getRowText(
      createMockContractCall(
        { to: mockMoonCatNFT.contractAddress, value: '0x0', data: [] },
        {
          txArgs: [mockAccount.address, SPENDER, mockMoonCatNFT.tokenId],
          txType: BraveWallet.TransactionType.ERC721SafeTransferFrom,
        },
      ),
    )
    expect(text).toContain(mockMoonCatNFT.name)
    expect(text).not.toContain('-')
  })

  it('shows who lost the access to a token', async () => {
    const row = await renderRow(makeUsdcApproval('0x0'))
    expect(row).toHaveTextContent(
      `${S.BRAVE_WALLET_TRANSACTION_TYPE_NAME_REVOKE_ACCESS} ${S.BRAVE_WALLET_ON}0x1111`,
    )
    expect(row).not.toHaveTextContent('0 USDC')
    expect(row.querySelector('leo-icon[name="check-normal"]')).not.toBeNull()
  })

  it("doesn't call an approval of a site a revocation", async () => {
    expect(
      await getRowText(makeUsdcApproval('0x0', mockUniswapOriginInfo)),
    ).toContain(S.BRAVE_WALLET_APPROVAL_TRANSACTION_INTENT)
  })

  it('shows that a contract lost the access to the account', async () => {
    const row = await renderRow(
      createMockContractCall(
        { to: mockAccount.address, value: '0x0', data: [] },
        { txType: BraveWallet.TransactionType.EthRemoveDelegation },
      ),
    )
    expect(row).toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_TYPE_NAME_REVOKE_ACCESS,
    )
    // No amount follows.
    expect(row).toHaveTextContent(
      new RegExp(`${S.BRAVE_WALLET_CONTRACT_WITH_FULL_ACCESS}EIP-7702$`),
    )
    expect(row.querySelector('leo-icon[name="check-normal"]')).not.toBeNull()
  })
})
