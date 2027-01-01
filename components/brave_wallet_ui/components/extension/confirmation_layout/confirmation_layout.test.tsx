// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// Types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'
import type {
  TokenSpending, //
} from '$wallet/common/hooks/use_approval_status'

// Utils
import { clickButton, getButton } from '$wallet/utils/nala_test_utils'
import { getAPIProxy } from '../../../common/async/bridge'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import {
  mockEthMainnet,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'
import {
  createMockContractCall,
  mockSolanaTransactionInfo,
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { ConfirmationLayout } from './confirmation_layout'

// Keep the real Nala controls, without the unrelated confirmation delay.
jest.mock('$wallet/common/hooks/use_disabled_delay', () => ({
  useDisabledDelay: () => false,
}))

const CONFIRM = S.BRAVE_WALLET_ALLOW_SPEND_CONFIRM_BUTTON
const REJECT = S.BRAVE_WALLET_ALLOW_SPEND_REJECT_BUTTON

const TOKEN = '0x1111111111111111111111111111111111111111'

const contractCall = createMockContractCall({
  to: '0x2222222222222222222222222222222222222222',
  value: '0x0',
  data: [],
})

const renderLayout = async ({
  transaction = contractCall,
  etherBalance = '1000000000000000000',
  allowance = '0x0',
  spending,
}: {
  transaction?: SerializableTransactionInfo
  etherBalance?: string
  allowance?: string | Promise<string>
  spending?: TokenSpending
} = {}) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      nativeBalanceRegistry: {
        [mockAccount.address]: {
          [mockEthMainnet.chainId]: etherBalance,
        },
      },
      networks: [mockEthMainnet, mockSolanaMainnetNetwork],
      transactionInfos: [deserializeTransaction(transaction)],
    },
  )
  const { jsonRpcService, txService } = getAPIProxy()
  jsonRpcService.getERC20TokenAllowance = jest.fn(async () => ({
    allowance: await allowance,
    error:
      allowance === ''
        ? BraveWallet.ProviderError.kInternalError
        : BraveWallet.ProviderError.kSuccess,
    errorMessage: '',
  }))
  txService.approveTransaction = jest.fn().mockResolvedValue({ status: true })
  txService.rejectTransaction = jest.fn().mockResolvedValue({ status: true })
  render(
    <ConfirmationLayout
      title=''
      heading=''
      description=''
      spending={spending}
    />,
    renderComponentOptionsWithMockStore(store),
  )
  await screen.findByText(CONFIRM)
  return txService
}

describe('ConfirmationLayout', () => {
  it.each([
    [CONFIRM, 'approveTransaction', 'rejectTransaction'],
    [REJECT, 'rejectTransaction', 'approveTransaction'],
  ] as const)(
    'does what the button "%s" says',
    async (button, method, otherMethod) => {
      const txService = await renderLayout()
      await clickButton(button)
      expect(txService[method]).toHaveBeenCalledWith(
        BraveWallet.CoinType.ETH,
        contractCall.chainId,
        contractCall.id,
      )
      expect(txService[otherMethod]).not.toHaveBeenCalled()
    },
  )

  it("doesn't confirm what the account can't pay", async () => {
    await renderLayout({ etherBalance: '0' })
    expect(getButton(CONFIRM)).toBeDisabled()
  })

  it('keeps Confirm disabled until the allowance arrives', async () => {
    const { promise, resolve } = Promise.withResolvers<string>()
    const txService = await renderLayout({
      allowance: promise,
      spending: { tokenAddress: TOKEN, amount: '100' },
    })
    const confirm = getButton(CONFIRM)
    expect(confirm).toBeDisabled()
    confirm.click()
    expect(txService.approveTransaction).not.toHaveBeenCalled()
    await act(async () => resolve('0x64'))
    expect(confirm).toBeEnabled()
  })

  it('keeps Reject available if the allowance check fails', async () => {
    jest.spyOn(console, 'error').mockImplementation()
    jest.spyOn(console, 'log').mockImplementation()
    const txService = await renderLayout({
      allowance: '',
      spending: { tokenAddress: TOKEN, amount: '100' },
    })
    await screen.findByText(S.BRAVE_WALLET_APPROVAL_UNAVAILABLE_ERROR)
    const confirm = getButton(CONFIRM)
    expect(confirm).toBeDisabled()
    confirm.click()
    expect(txService.approveTransaction).not.toHaveBeenCalled()
    expect(getButton(REJECT)).toBeEnabled()
    await clickButton(REJECT)
    expect(txService.rejectTransaction).toHaveBeenCalledWith(
      BraveWallet.CoinType.ETH,
      contractCall.chainId,
      contractCall.id,
    )
  })

  it.each([
    ['0x63', 1],
    ['0x64', 0],
  ])(
    'asks for the approval first if the allowance is too low: %s',
    async (allowance, errorCount) => {
      await renderLayout({
        allowance,
        spending: { tokenAddress: TOKEN, amount: '100' },
      })
      expect(
        screen.queryAllByText(S.BRAVE_WALLET_APPROVAL_MISSING_ERROR),
      ).toHaveLength(errorCount)
      expect(getButton(CONFIRM).disabled).toBe(errorCount === 1)
    },
  )

  it.each([
    ['Ethereum', contractCall, 1],
    ['Solana', mockSolanaTransactionInfo, 0],
  ])(
    'lets the user change the network fee if it is possible: %s',
    async (_, transaction, buttonCount) => {
      await renderLayout({ transaction })
      expect(
        screen.queryAllByText(S.BRAVE_WALLET_ALLOW_SPEND_EDIT_BUTTON),
      ).toHaveLength(buttonCount)
    },
  )
})
