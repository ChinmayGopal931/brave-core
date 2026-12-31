// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import {
  NATIVE_EVM_ASSET_CONTRACT_ADDRESS, //
} from '$wallet/common/constants/magics'

// hooks
import { useEarnBalances } from '$wallet/common/hooks/use_earn'

// options
import { EarnOptionId, getEarnOption } from '$wallet/options/earn_options'

// utils
import { getAPIProxy } from '../../../async/bridge'
import { encodeCall } from '$wallet/utils/abi_utils'
import { SELECTORS } from '$wallet/utils/earn_transaction_utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockBtcAccount,
  mockSolanaAccount,
} from '$wallet/common/constants/mocks'

const getReceipt = (optionId: EarnOptionId) =>
  getEarnOption(optionId).receipt!.address

const TOKEN_BALANCES: Record<string, string> = {
  [NATIVE_EVM_ASSET_CONTRACT_ADDRESS]: '0x5',
  [getEarnOption('usdc').assetAddress]: '0x6',
  [getEarnOption('usdt').assetAddress]: '0x0',
  [getEarnOption('usds').assetAddress]: '0x0',
  [getEarnOption('dai').assetAddress]: '0x7',
  [getReceipt('eth')]: '0xc8',
  [getReceipt('usdc')]: '0x64',
  [getReceipt('usdt')]: '0x0',
  [getReceipt('usds')]: '0x50',
}

/** Asks a function of the token that stands for a deposit. */
const makeQuestion = (optionId: EarnOptionId, selector: string, arg: string) =>
  JSON.stringify([
    { to: getReceipt(optionId), data: encodeCall(selector, arg) },
    'latest',
  ])

const ANSWERS: Record<string, unknown> = {
  [makeQuestion('eth', SELECTORS.sharesOf, mockAccount.address)]: '0xa0',
  [makeQuestion('usdc', SELECTORS.scaledBalanceOf, mockAccount.address)]:
    '0x5a',
  [makeQuestion('usds', SELECTORS.convertToAssets, '80')]: '0x63',
  getEpochInfo: { epoch: 100 },
  getProgramAccounts: [
    {
      pubkey: 'stake',
      account: {
        lamports: 3000,
        data: {
          parsed: {
            info: {
              stake: {
                delegation: {
                  activationEpoch: '5',
                  deactivationEpoch: '18446744073709551615',
                  voter: 'validator',
                },
              },
            },
          },
        },
      },
    },
  ],
}

/** `missing` is a token, a function or a method that doesn't answer. */
const renderBalances = async (missing = 'nothing') => {
  const store = createMockStore(
    {},
    { accountInfos: [mockAccount, mockBtcAccount, mockSolanaAccount] },
  )
  const { jsonRpcService } = getAPIProxy()
  jsonRpcService.getERC20TokenBalances = jest.fn(
    async (contracts: string[]) => ({
      balances: contracts.map((contractAddress) => ({
        contractAddress: contractAddress.toLowerCase(),
        balance:
          contractAddress === missing
            ? undefined
            : TOKEN_BALANCES[contractAddress],
      })),
      error: BraveWallet.ProviderError.kSuccess,
      errorMessage: '',
    }),
  )
  jsonRpcService.getSolanaBalance = jest.fn().mockResolvedValue(
    missing === 'getSolanaBalance'
      ? {
          balance: BigInt(0),
          error: BraveWallet.SolanaProviderError.kInternalError,
          errorMessage: 'No answer',
        }
      : {
          balance: BigInt(9000),
          error: BraveWallet.SolanaProviderError.kSuccess,
          errorMessage: '',
        },
  )
  const readFromNetwork = jest.fn(
    async (_chainId: string, _coin: number, method: string, params: string) => {
      const question = method === 'eth_call' ? params : method
      return {
        errorMessage: question.includes(missing) ? 'No answer' : '',
        result: JSON.stringify(ANSWERS[question]),
      }
    },
  )
  jsonRpcService.readFromNetwork = readFromNetwork
  const { result } = renderHook(
    () => useEarnBalances(),
    renderHookOptionsWithMockStore(store),
  )
  await waitFor(() => expect(result.current.isLoading).toBe(false))
  return { ...result.current, readFromNetwork }
}

describe('getEarnBalances', () => {
  it('reads what every account has and what it deposited', async () => {
    const { balances, isIncomplete } = await renderBalances()
    expect(isIncomplete).toBe(false)
    expect(
      balances.map(({ available, deposited, optionId, shares }) => [
        optionId,
        available,
        deposited,
        shares,
      ]),
    ).toEqual([
      ['eth', '5', '200', '160'],
      ['usdc', '6', '100', '90'],
      ['usdt', '0', '0', '0'],
      // The token of Sky says how many shares there are, not their value.
      ['usds', '0', '99', '80'],
      // Becomes USDS, so it never counts twice.
      ['dai', '7', '0', '0'],
      ['sol', '9000', '3000', '0'],
    ])
    expect(balances[5]).toEqual({
      optionId: 'sol',
      accountId: mockSolanaAccount.accountId,
      available: '9000',
      deposited: '3000',
      shares: '0',
      stakes: [
        {
          address: 'stake',
          lamports: '3000',
          state: 'earning',
          validatorAddress: 'validator',
        },
      ],
    })
  })

  it('only asks for stakes that the account can withdraw', async () => {
    const { readFromNetwork } = await renderBalances()
    const params = readFromNetwork.mock.calls.find(
      ([, , method]) => method === 'getProgramAccounts',
    )![3]
    expect(JSON.parse(params)[1].filters).toEqual([
      { dataSize: 200 },
      // After the version, the rent and the address that may stop the stake.
      {
        memcmp: { offset: 4 + 8 + 32, bytes: mockSolanaAccount.address },
      },
    ])
  })

  it.each([
    [getReceipt('usdc'), ['sol']],
    [SELECTORS.convertToAssets, ['sol']],
    ['getSolanaBalance', ['eth', 'usdc', 'usdt', 'usds', 'dai']],
    ['getProgramAccounts', ['eth', 'usdc', 'usdt', 'usds', 'dai']],
  ])('tells that balances are missing without %s', async (missing, options) => {
    const { balances, isIncomplete } = await renderBalances(missing)
    expect(isIncomplete).toBe(true)
    expect(balances.map(({ optionId }) => optionId)).toEqual(options)
  })
})
