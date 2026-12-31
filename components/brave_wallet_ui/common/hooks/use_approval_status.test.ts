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

// constants
import { defaultQuerySubscriptionOptions } from '../slices/constants'

// hooks
import { useApprovalStatus } from './use_approval_status'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
import { getDepositCall } from '$wallet/utils/earn_transaction_utils'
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

const approvalData = {
  chainId: deposit.chainId,
  nonce: '0x0',
  gasPrice: '0x1',
  gasLimit: '0x10000',
  to: TOKEN,
  value: '0x0',
  data: [],
}

const approval: SerializableTransactionInfo = {
  ...mockedErc20ApprovalTransaction,
  fromAccountId: mockAccount.accountId,
  txStatus: TransactionStatus.Submitted,
  txDataUnion: { ethTxData: approvalData },
  // The browser writes these addresses in lower case.
  txArgs: [SPENDER.toLowerCase(), '0x64'],
  effectiveRecipient: TOKEN,
}

const renderApproval = async (
  allowance: string,
  transactions: SerializableTransactionInfo[] = [],
  target = deposit,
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
      () => useApprovalStatus(target, { tokenAddress: TOKEN, amount: '100' }),
      renderHookOptionsWithMockStore(store),
    ),
  )
  expect(getAllowance).toHaveBeenCalledWith(
    TOKEN,
    mockAccount.address,
    SPENDER,
    BraveWallet.MAINNET_CHAIN_ID,
  )
  return { result, getAllowance }
}

const getApprovalStatus = async (
  allowance: string,
  transactions: SerializableTransactionInfo[] = [],
) => (await renderApproval(allowance, transactions)).result.current

describe('useApprovalStatus', () => {
  it.each([
    ['0x64', 'ready'],
    ['0x63', 'missing'],
    ['0x0', 'missing'],
  ])('compares the allowance %s with the amount', async (allowance, status) => {
    expect(await getApprovalStatus(allowance)).toBe(status)
  })

  it('distinguishes a failed check from a missing approval', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    expect(await getApprovalStatus('')).toBe('unavailable')
  })

  it('stops using a cached allowance when the refresh fails and retries', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { pollingInterval } = defaultQuerySubscriptionOptions
    jest.useFakeTimers()
    try {
      const { result, getAllowance } = await renderApproval('0x64')
      expect(result.current).toBe('ready')
      getAllowance.mockResolvedValueOnce({
        allowance: '',
        error: ProviderError.kInternalError,
        errorMessage: '',
      })
      await act(async () => jest.advanceTimersByTimeAsync(pollingInterval))
      expect(result.current).toBe('unavailable')
      await act(async () => jest.advanceTimersByTimeAsync(pollingInterval))
      expect(result.current).toBe('ready')
    } finally {
      jest.useRealTimers()
    }
  })

  it('accepts a submitted approval immediately before a numbered deposit', async () => {
    expect(await getApprovalStatus('0x0', [approval])).toBe('ready')
  })

  it('waits for proof that a pending approval precedes an unnumbered deposit', async () => {
    // An approval is queued at 8. If the network is at 7, the wallet assigns
    // the deposit 7. See EthNonceTrackerUnitTest.FillsGapBeforeSubmittedTx.
    const pending = {
      ...approval,
      txDataUnion: { ethTxData: { ...approvalData, nonce: '0x8' } },
    }
    const unnumbered = {
      ...deposit,
      txDataUnion: { ethTxData: { ...approvalData, to: SPENDER, nonce: '' } },
    }
    const { result } = await renderApproval('0x0', [pending], unnumbered)
    expect(result.current).not.toBe('ready')
  })

  it('accounts for a submitted revocation even if the current allowance is enough', async () => {
    const revoke = { ...approval, txArgs: [SPENDER, '0x0'] }
    expect(await getApprovalStatus('0x64', [revoke])).toBe('missing')
  })

  it('uses a confirmed allowance for an unnumbered deposit', async () => {
    const target = {
      ...deposit,
      txDataUnion: { ethTxData: { ...approvalData, to: SPENDER, nonce: '' } },
    }
    const { result } = await renderApproval('0x64', [], target)
    expect(result.current).toBe('ready')
  })

  it('does not block a deposit for a pending call to another contract', async () => {
    const other = {
      ...deposit,
      id: 'other',
      txStatus: TransactionStatus.Submitted,
      txDataUnion: { ethTxData: { ...approvalData, to: TOKEN } },
    }
    expect(await getApprovalStatus('0x64', [other])).toBe('ready')
  })

  it('ignores a revocation that can only execute after the deposit', async () => {
    const revoke = {
      ...approval,
      txDataUnion: { ethTxData: { ...approvalData, nonce: '0x2' } },
      txArgs: [SPENDER, '0x0'],
    }
    expect(await getApprovalStatus('0x64', [revoke])).toBe('ready')
  })

  it('does not assume an approval wins against a cancellation', async () => {
    const cancel = {
      ...approval,
      id: 'cancel',
      txArgs: [],
      txType: BraveWallet.TransactionType.Other,
    }
    expect(await getApprovalStatus('0x0', [approval, cancel])).toBe('missing')
  })

  it.each<[string, Partial<SerializableTransactionInfo>]>([
    ['is signed only', { txStatus: TransactionStatus.Signed }],
    ['is approved but not submitted', { txStatus: TransactionStatus.Approved }],
    ['has the same nonce as the deposit', { txDataUnion: deposit.txDataUnion }],
    [
      'is already mined but the allowance is insufficient',
      {
        txStatus: TransactionStatus.Confirmed,
        confirmedTime: { msec: 1001 },
      },
    ],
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
    [
      'is for another token',
      { txDataUnion: { ethTxData: { ...approvalData, to: SPENDER } } },
    ],
    [
      'has no nonce',
      { txDataUnion: { ethTxData: { ...approvalData, nonce: '' } } },
    ],
    ['is for another chain', { chainId: BraveWallet.POLYGON_MAINNET_CHAIN_ID }],
    [
      'is for another account',
      { fromAccountId: { ...mockAccount.accountId, uniqueKey: 'other' } },
    ],
  ])('does not count an approval that %s', async (_, tx) => {
    expect(await getApprovalStatus('0x0', [{ ...approval, ...tx }])).toBe(
      'missing',
    )
  })

  it('does not count allowance that an earlier Aave deposit will use', async () => {
    const option = getEarnOption('usdc')
    const call = getDepositCall(option, '100000000', mockAccount.address)
    const prior = createMockContractCall(call, {
      id: 'first-deposit',
      txStatus: TransactionStatus.Submitted,
    })
    prior.txDataUnion.ethTxData1559!.baseData.nonce = '0x0'
    const next = createMockContractCall(call, { id: 'second-deposit' })
    next.txDataUnion.ethTxData1559!.baseData.nonce = '0x1'
    const store = createMockStore(
      {},
      {
        transactionInfos: [deserializeTransaction(prior)],
      },
    )
    getAPIProxy().jsonRpcService.getERC20TokenAllowance = jest
      .fn()
      .mockResolvedValue({
        allowance: '0x5f5e100', // Exactly 100 USDC for two deposits of 100 USDC each.
        error: ProviderError.kSuccess,
        errorMessage: '',
      })
    const { result } = await act(async () =>
      renderHook(
        () =>
          useApprovalStatus(next, {
            tokenAddress: option.assetAddress,
            amount: '100000000',
          }),
        renderHookOptionsWithMockStore(store),
      ),
    )
    expect(result.current).not.toBe('ready')
  })

  it('asks nothing if the transaction takes no tokens', () => {
    const { result } = renderHook(
      () => useApprovalStatus(deposit, undefined),
      renderHookOptionsWithMockStore(createMockStore({})),
    )
    expect(result.current).toBe('ready')
  })
})
