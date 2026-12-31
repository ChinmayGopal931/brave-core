// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'
import type WalletApiProxy from '$wallet/common/wallet_api_proxy'

// options
import { getEarnOption } from '$wallet/options/earn_options'

// utils
import { encodeCall } from '$wallet/utils/abi_utils'
import {
  getDepositCall,
  getWithdrawCall,
  SELECTORS,
} from '$wallet/utils/earn_transaction_utils'
import { hexStrToNumberArray } from '$wallet/utils/hex-utils'
import { APPROVAL_CLEANUP_ERROR } from '../add_evm_transactions'
import { addEarnTransactions } from './earn_transactions'

// mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import { createMockStake } from '$wallet/stories/mock-data/mock-earn'

const APPROVE = '095ea7b3'
const USDC = getEarnOption('usdc')
const USDT = getEarnOption('usdt')

const makeApi = (props: {
  allowance?: string
  isAllowanceKnown?: boolean
  canApprove?: boolean
  failsAt?: number
}) => {
  const {
    allowance = '0x0',
    canApprove = true,
    failsAt,
    isAllowanceKnown = true,
  } = props
  let count = 0
  const addTransaction = jest.fn(async (_: object) => {
    count++
    return count === failsAt
      ? { success: false, txMetaId: '', errorMessage: 'Not added' }
      : { success: true, txMetaId: `transaction ${count}`, errorMessage: '' }
  })
  const rejectTransaction = jest.fn().mockResolvedValue({ status: true })
  const getAllowance = jest.fn(async (..._: string[]) => ({
    allowance,
    error: isAllowanceKnown
      ? BraveWallet.ProviderError.kSuccess
      : BraveWallet.ProviderError.kInternalError,
    errorMessage: isAllowanceKnown ? '' : 'No answer',
  }))
  const readFromNetwork = jest.fn(async (..._: unknown[]) => ({
    errorMessage: '',
    result: JSON.stringify('0x2a'),
  }))
  const api = {
    ethTxManagerProxy: {
      makeERC20ApproveData: async (spender: string, amount: string) => ({
        success: canApprove,
        data: canApprove
          ? hexStrToNumberArray(encodeCall(APPROVE, spender, BigInt(amount)))
          : [],
      }),
    },
    jsonRpcService: {
      getERC20TokenAllowance: getAllowance,
      readFromNetwork,
    },
    txService: {
      addUnapprovedEvmTransaction: addTransaction,
      rejectTransaction,
    },
  } as unknown as WalletApiProxy
  return {
    addTransaction,
    api,
    getAllowance,
    readFromNetwork,
    rejectTransaction,
  }
}

const makeTransaction = (
  call: { to: string; value: string; data: number[] },
  gasLimit = '',
) => ({
  chainId: BraveWallet.MAINNET_CHAIN_ID,
  from: mockAccount.accountId,
  gasLimit,
  swapInfo: undefined,
  ...call,
})

const makeApproval = (
  { assetAddress, contractAddress }: typeof USDC,
  amount: string,
) =>
  makeTransaction({
    to: assetAddress,
    value: '0x0',
    data: hexStrToNumberArray(encodeCall(APPROVE, contractAddress, amount)),
  })

describe('addEarnTransactions', () => {
  const deposit = (
    api: WalletApiProxy,
    optionId: 'eth' | 'usdc' | 'usdt',
    amount: string = '1000',
  ) =>
    addEarnTransactions(api, {
      type: 'deposit',
      optionId,
      accountId: mockAccount.accountId,
      amount,
    })

  it('asks for an approval of the exact amount before a deposit', async () => {
    const { addTransaction, api, getAllowance } = makeApi({
      allowance: '0x3e7',
    })
    await deposit(api, 'usdc')
    expect(getAllowance).toHaveBeenCalledWith(
      USDC.assetAddress,
      mockAccount.address,
      USDC.contractAddress,
      BraveWallet.MAINNET_CHAIN_ID,
    )
    expect(addTransaction.mock.calls).toEqual([
      [makeApproval(USDC, '1000')],
      [
        makeTransaction(
          getDepositCall(USDC, '1000', mockAccount.address),
          '0x55730',
        ),
      ],
    ])
  })

  it('needs no other approval if the last one is large enough', async () => {
    const { addTransaction, api } = makeApi({ allowance: '0x3e8' })
    await deposit(api, 'usdc')
    expect(addTransaction.mock.calls).toEqual([
      [makeTransaction(getDepositCall(USDC, '1000', mockAccount.address))],
    ])
  })

  it.each([
    ['0x0', ['1000']],
    ['0x1', ['0', '1000']],
  ])(
    'only takes back an approval of USDT if there is one: %s',
    async (allowance, approvals) => {
      const { addTransaction, api } = makeApi({ allowance })
      await deposit(api, 'usdt')
      expect(addTransaction.mock.calls).toEqual([
        ...approvals.map((amount) => [makeApproval(USDT, amount)]),
        [
          makeTransaction(
            getDepositCall(USDT, '1000', mockAccount.address),
            '0x55730',
          ),
        ],
      ])
    },
  )

  it('needs no approval for ETH', async () => {
    const { addTransaction, api } = makeApi({})
    await deposit(api, 'eth')
    expect(addTransaction).toHaveBeenCalledTimes(1)
    expect(addTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        to: getEarnOption('eth').contractAddress,
        value: '0x3e8',
      }),
    )
  })

  it('leaves no approval behind if the deposit fails', async () => {
    const { api, rejectTransaction } = makeApi({ allowance: '0x1', failsAt: 3 })
    await expect(deposit(api, 'usdt')).rejects.toThrow('Not added')
    expect(rejectTransaction.mock.calls).toEqual([
      [BraveWallet.CoinType.ETH, BraveWallet.MAINNET_CHAIN_ID, 'transaction 1'],
      [BraveWallet.CoinType.ETH, BraveWallet.MAINNET_CHAIN_ID, 'transaction 2'],
    ])
  })

  it.each([
    ['the last approval is unknown', { isAllowanceKnown: false }],
    ["a new approval can't be made", { canApprove: false }],
  ])('adds nothing if %s', async (_, answers) => {
    const { addTransaction, api } = makeApi(answers)
    await expect(deposit(api, 'usdc')).rejects.toThrow()
    expect(addTransaction).not.toHaveBeenCalled()
  })

  it('rejects a pending approval when adding the deposit throws', async () => {
    const { api, addTransaction, rejectTransaction } = makeApi({})
    addTransaction
      .mockResolvedValueOnce({
        success: true,
        txMetaId: 'approval',
        errorMessage: '',
      })
      .mockRejectedValueOnce(new Error('Disconnected'))
    await expect(deposit(api, 'usdc')).rejects.toThrow()
    expect(rejectTransaction).toHaveBeenCalledWith(
      BraveWallet.CoinType.ETH,
      BraveWallet.MAINNET_CHAIN_ID,
      'approval',
    )
  })

  it.each(['refused', 'disconnected'])(
    'attempts both USDT approvals if cleanup of the first is %s',
    async (failure) => {
      const { api, rejectTransaction } = makeApi({
        allowance: '0x1',
        failsAt: 3,
      })
      if (failure === 'refused') {
        rejectTransaction.mockResolvedValueOnce({ status: false })
      } else {
        rejectTransaction.mockRejectedValueOnce(new Error('Disconnected'))
      }
      await expect(deposit(api, 'usdt')).rejects.toThrow(APPROVAL_CLEANUP_ERROR)
      expect(rejectTransaction.mock.calls.map(([, , id]) => id)).toEqual([
        'transaction 1',
        'transaction 2',
      ])
    },
  )

  it('only rolls back the failed attempt and allows a retry', async () => {
    const { api, addTransaction, rejectTransaction } = makeApi({ failsAt: 4 })
    await deposit(api, 'usdc')
    await expect(deposit(api, 'usdc')).rejects.toThrow('Not added')
    await deposit(api, 'usdc')
    expect(addTransaction).toHaveBeenCalledTimes(6)
    expect(rejectTransaction.mock.calls).toEqual([
      [BraveWallet.CoinType.ETH, BraveWallet.MAINNET_CHAIN_ID, 'transaction 3'],
    ])
  })

  it('never deposits without an amount', async () => {
    const { addTransaction, api } = makeApi({})
    await expect(deposit(api, 'eth', '')).rejects.toThrow(
      'A deposit needs an amount',
    )
    expect(addTransaction).not.toHaveBeenCalled()
  })

  it('takes the exact amount out of Aave', async () => {
    const { addTransaction, api } = makeApi({})
    await addEarnTransactions(api, {
      type: 'withdraw',
      optionId: 'usdc',
      accountId: mockAccount.accountId,
      amount: '500',
    })
    expect(addTransaction.mock.calls).toEqual([
      [
        makeTransaction(
          getWithdrawCall(USDC, '500', mockAccount.address, '42'),
        ),
      ],
    ])
  })

  it('takes every share out of Sky', async () => {
    const { addTransaction, api, readFromNetwork } = makeApi({})
    await addEarnTransactions(api, {
      type: 'withdraw',
      optionId: 'usds',
      accountId: mockAccount.accountId,
    })
    expect(addTransaction.mock.calls).toEqual([
      [
        makeTransaction(
          getWithdrawCall(
            getEarnOption('usds'),
            undefined,
            mockAccount.address,
            '42',
          ),
        ),
      ],
    ])
    expect(readFromNetwork).toHaveBeenCalledWith(
      BraveWallet.MAINNET_CHAIN_ID,
      BraveWallet.CoinType.ETH,
      'eth_call',
      JSON.stringify([
        {
          to: getEarnOption('usds').receipt!.address,
          data: encodeCall(SELECTORS.balanceOf, mockAccount.address),
        },
        'latest',
      ]),
    )
  })

  describe('on Solana', () => {
    const { accountId, address } = mockSolanaAccount
    const stake = createMockStake('stopped', '7000')
    const newStake = {
      type: 'deposit',
      optionId: 'sol',
      accountId,
      amount: '1000',
      validatorAddress: 'validator',
    } as const

    const makeSolanaApi = (props: { canMake?: boolean; canAdd?: boolean }) => {
      const { canAdd = true, canMake = true } = props
      const make = (name: string) =>
        jest.fn(async (..._: unknown[]) => ({
          txData: canMake ? { name } : null,
          errorMessage: canMake ? '' : 'Not made',
        }))
      const solanaTxManagerProxy = {
        makeStakeTxData: make('stake'),
        makeDeactivateStakeTxData: make('stop'),
        makeWithdrawStakeTxData: make('withdraw'),
      }
      const addTransaction = jest.fn(async (..._: unknown[]) => ({
        success: canAdd,
        errorMessage: canAdd ? '' : 'Not added',
      }))
      const api = {
        solanaTxManagerProxy,
        txService: { addUnapprovedSolanaTransaction: addTransaction },
      } as unknown as WalletApiProxy
      return { addTransaction, api, ...solanaTxManagerProxy }
    }

    it('makes, stops and withdraws a stake', async () => {
      const {
        addTransaction,
        api,
        makeDeactivateStakeTxData,
        makeStakeTxData,
        makeWithdrawStakeTxData,
      } = makeSolanaApi({})
      const request = { optionId: 'sol', accountId } as const

      await addEarnTransactions(api, newStake)
      expect(makeStakeTxData).toHaveBeenCalledWith(
        address,
        'validator',
        BigInt(1000),
      )

      await addEarnTransactions(api, { ...request, type: 'stop', stake })
      expect(makeDeactivateStakeTxData).toHaveBeenCalledWith(
        address,
        stake.address,
      )

      await addEarnTransactions(api, { ...request, type: 'withdraw', stake })
      expect(makeWithdrawStakeTxData).toHaveBeenCalledWith(
        address,
        stake.address,
        BigInt(7000),
      )

      expect(addTransaction.mock.calls).toEqual(
        ['stake', 'stop', 'withdraw'].map((name) => [
          { name },
          BraveWallet.SOLANA_MAINNET,
          accountId,
          null,
        ]),
      )
    })

    it('never stakes without a validator', async () => {
      const { addTransaction, api } = makeSolanaApi({})
      await expect(
        addEarnTransactions(api, { ...newStake, validatorAddress: undefined }),
      ).rejects.toThrow('The request is incomplete')
      expect(addTransaction).not.toHaveBeenCalled()
    })

    it("tells that a stake can't be made or added", async () => {
      const { addTransaction, api } = makeSolanaApi({ canMake: false })
      await expect(addEarnTransactions(api, newStake)).rejects.toThrow(
        'Not made',
      )
      expect(addTransaction).not.toHaveBeenCalled()

      await expect(
        addEarnTransactions(makeSolanaApi({ canAdd: false }).api, newStake),
      ).rejects.toThrow('Not added')
    })
  })
})
