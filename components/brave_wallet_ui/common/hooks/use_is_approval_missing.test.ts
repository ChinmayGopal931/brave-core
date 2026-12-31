// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'

// hooks
import { useIsApprovalMissing } from './use_is_approval_missing'

// utils
import { getAPIProxy } from '../async/bridge'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount } from '../constants/mocks'
import {
  createMockContractCall,
  mockedErc20ApprovalTransaction,
} from '$wallet/stories/mock-data/mock-transaction-info'

const { ProviderError, TransactionStatus } = BraveWallet

const SPENDER = '0xAAAAaaaaAAAAaaaaAAAAaaaaAAAAaaaaAAAAaaaa'
const TOKEN = '0xBBBBbbbbBBBBbbbbBBBBbbbbBBBBbbbbBBBBbbbb'

const deposit = createMockContractCall(
  { to: SPENDER, value: '0x0', data: [] },
  { createdTime: { msec: 1000 } },
)

const approval: SerializableTransactionInfo = {
  ...mockedErc20ApprovalTransaction,
  fromAccountId: mockAccount.accountId,
  txStatus: TransactionStatus.Submitted,
  // The browser writes these addresses in lower case.
  txArgs: [SPENDER.toLowerCase(), '0x64'],
  effectiveRecipient: TOKEN,
}

const getIsApprovalMissing = async (
  allowance: string,
  transactions: SerializableTransactionInfo[] = [],
) => {
  const store = createMockStore(
    {},
    { transactionInfos: transactions.map(deserializeTransaction) },
  )
  const getAllowance = jest.fn().mockResolvedValue({
    allowance,
    error: allowance ? ProviderError.kSuccess : ProviderError.kInternalError,
    errorMessage: '',
  })
  getAPIProxy().jsonRpcService.getERC20TokenAllowance = getAllowance
  const { result } = await act(async () =>
    renderHook(
      () =>
        useIsApprovalMissing(deposit, { tokenAddress: TOKEN, amount: '100' }),
      renderHookOptionsWithMockStore(store),
    ),
  )
  expect(getAllowance).toHaveBeenCalledWith(
    TOKEN,
    mockAccount.address,
    SPENDER,
    BraveWallet.MAINNET_CHAIN_ID,
  )
  return result.current
}

describe('useIsApprovalMissing', () => {
  it.each([
    ['0x64', false],
    ['0x63', true],
    ['0x0', true],
  ])(
    'compares the allowance %s with the amount',
    async (allowance, isMissing) => {
      expect(await getIsApprovalMissing(allowance)).toBe(isMissing)
    },
  )

  it('blocks nothing if the network does not answer', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    expect(await getIsApprovalMissing('')).toBe(false)
  })

  it.each<[string, Partial<SerializableTransactionInfo>]>([
    ['is on its way', {}],
    [
      'was just confirmed',
      {
        txStatus: TransactionStatus.Confirmed,
        confirmedTime: { msec: 1001 },
      },
    ],
  ])('counts an approval that %s', async (_, tx) => {
    expect(await getIsApprovalMissing('0x0', [{ ...approval, ...tx }])).toBe(
      false,
    )
  })

  it.each<[string, Partial<SerializableTransactionInfo>]>([
    ['is not confirmed yet', { txStatus: TransactionStatus.Unapproved }],
    [
      'failed',
      { txStatus: TransactionStatus.Error, confirmedTime: { msec: 1001 } },
    ],
    [
      'an earlier deposit used',
      {
        txStatus: TransactionStatus.Confirmed,
        confirmedTime: { msec: 999 },
      },
    ],
    ['is too small', { txArgs: [SPENDER, '0x63'] }],
    ['is for another contract', { txArgs: [TOKEN, '0x64'] }],
    ['is for another token', { effectiveRecipient: SPENDER }],
  ])('does not count an approval that %s', async (_, tx) => {
    expect(await getIsApprovalMissing('0x0', [{ ...approval, ...tx }])).toBe(
      true,
    )
  })

  it('asks nothing if the transaction takes no tokens', () => {
    const { result } = renderHook(
      () => useIsApprovalMissing(deposit, undefined),
      renderHookOptionsWithMockStore(createMockStore({})),
    )
    expect(result.current).toBe(false)
  })
})
