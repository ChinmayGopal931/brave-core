// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// queries
import {
  useGetAccountDelegationsQuery,
  useGetERC20AllowanceQuery,
  useGetTokenApprovalsQuery,
  useRemoveAccountDelegationMutation,
  useRevokeTokenApprovalsMutation,
  walletApi,
} from '../api.slice'

// utils
import { getAPIProxy } from '../../async/bridge'
import { TokenApproval } from '$wallet/utils/approval_utils'
import { deserializeTransaction } from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockEthAccount,
  mockFilecoinEVMMMainnetNetwork,
  mockSolanaAccount,
} from '$wallet/common/constants/mocks'
import {
  mockEthMainnet,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'
import {
  mockedErc20ApprovalTransaction,
  mockSolanaTransactionInfo,
} from '$wallet/stories/mock-data/mock-transaction-info'

const {
  ProviderError,
  SolanaProviderError,
  TransactionStatus,
  TransactionType,
} = BraveWallet

type MockStore = ReturnType<typeof createMockStore>

const TOKEN = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48'
const SPENDER = '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae'
const FILECOIN_CHAIN_ID = mockFilecoinEVMMMainnetNetwork.chainId

const toTopic = (address: string) =>
  '0x' + address.slice(2).toLowerCase().padStart(64, '0')

const makeApprovalTransaction = (
  amount: string,
  createdTime = 0,
): BraveWallet.TransactionInfo => ({
  ...deserializeTransaction(mockedErc20ApprovalTransaction),
  txStatus: TransactionStatus.Confirmed,
  txArgs: [SPENDER, amount],
  effectiveRecipient: TOKEN,
  createdTime: { msec: createdTime },
})

const makeStore = (transactionInfos: BraveWallet.TransactionInfo[] = []) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      networks: [
        mockEthMainnet,
        mockFilecoinEVMMMainnetNetwork,
        mockSolanaMainnetNetwork,
      ],
      transactionInfos,
    },
  )
  const { braveWalletService, ethTxManagerProxy, jsonRpcService, txService } =
    getAPIProxy()
  braveWalletService.discoverEthAllowances = jest
    .fn()
    .mockResolvedValue({ allowances: [], incompleteChainIds: [] })
  jsonRpcService.getERC20TokenAllowance = jest
    .fn()
    .mockResolvedValue({ allowance: '0x32', error: ProviderError.kSuccess })
  jsonRpcService.getERC20TokenBalance = jest
    .fn()
    .mockResolvedValue({ balance: '0x64' })
  jsonRpcService.getERC721OwnerOf = jest
    .fn()
    .mockResolvedValue({ ownerAddress: '' })
  jsonRpcService.getSolanaTokenDelegates = jest
    .fn()
    .mockResolvedValue({ delegates: [], error: SolanaProviderError.kSuccess })
  ethTxManagerProxy.makeERC20ApproveData = jest
    .fn()
    .mockResolvedValue({ success: true, data: [1] })
  txService.addUnapprovedEvmTransaction = jest
    .fn()
    .mockResolvedValue({ success: true })
  return { store, braveWalletService, jsonRpcService, txService }
}

const getData = async <T>(store: MockStore, useQuery: () => { data?: T }) => {
  const { result } = renderHook(useQuery, renderHookOptionsWithMockStore(store))
  await waitFor(() => expect(result.current.data).toBeDefined())
  return result.current.data
}

const approval = {
  accountId: mockAccount.accountId,
  chainId: mockEthMainnet.chainId,
  tokenAddress: TOKEN,
  spenderAddress: SPENDER,
}

const solanaDelegate: BraveWallet.SolanaTokenDelegate = {
  tokenAccount: 'token account',
  tokenProgramId: BraveWallet.SOLANA_TOKEN_PROGRAM_ID,
  mint: 'mint',
  delegate: 'delegate',
  delegatedAmount: '50',
  balance: '100',
  decimals: 6,
}

const solanaApproval: TokenApproval = {
  accountId: mockSolanaAccount.accountId,
  chainId: mockSolanaMainnetNetwork.chainId,
  tokenAddress: 'mint',
  spenderAddress: 'delegate',
  allowance: '50',
  balance: '100',
  solanaDelegate,
}

it('refreshes a deposit allowance when an earlier spend confirms', async () => {
  const { store, jsonRpcService } = makeStore()
  const { result } = renderHook(
    () =>
      useGetERC20AllowanceQuery({
        chainId: mockEthMainnet.chainId,
        ownerAddress: mockAccount.accountId.address,
        contractAddress: TOKEN,
        spenderAddress: SPENDER,
      }),
    renderHookOptionsWithMockStore(store),
  )
  await waitFor(() => expect(result.current.currentData).toEqual('0x32'))
  jsonRpcService.getERC20TokenAllowance = jest
    .fn()
    .mockResolvedValue({ allowance: '0x0', error: ProviderError.kSuccess })
  await act(async () => {
    await store.dispatch(
      walletApi.endpoints.transactionStatusChanged.initiate({
        chainId: mockEthMainnet.chainId,
        coinType: BraveWallet.CoinType.ETH,
        fromAccountId: mockAccount.accountId,
        id: 'earlier-deposit',
        txStatus: TransactionStatus.Confirmed,
      }),
    )
  })
  await waitFor(() => expect(result.current.currentData).toEqual('0x0'))
})

describe('getTokenApprovals', () => {
  it('asks the token how much a spender can take now', async () => {
    const { store, braveWalletService, jsonRpcService } = makeStore()
    braveWalletService.discoverEthAllowances = jest.fn().mockResolvedValue({
      allowances: [
        {
          chainId: mockEthMainnet.chainId,
          contractAddress: TOKEN,
          approverAddress: toTopic(mockAccount.address),
          spenderAddress: toTopic(SPENDER),
          amount: '0x64',
        },
      ],
      incompleteChainIds: [],
    })
    expect(await getData(store, useGetTokenApprovalsQuery)).toEqual({
      approvals: [{ ...approval, allowance: '0x32', balance: '0x64' }],
      incompleteChainIds: [],
    })
    expect(jsonRpcService.getERC20TokenAllowance).toHaveBeenCalledWith(
      TOKEN,
      mockAccount.address,
      SPENDER,
      mockEthMainnet.chainId,
    )
    expect(jsonRpcService.getERC20TokenBalance).toHaveBeenCalledWith(
      TOKEN,
      mockAccount.address,
      mockEthMainnet.chainId,
    )
  })

  it('finds who can use a token account on Solana', async () => {
    const { store, jsonRpcService } = makeStore()
    jsonRpcService.getSolanaTokenDelegates = jest.fn().mockResolvedValue({
      delegates: [solanaDelegate],
      error: SolanaProviderError.kSuccess,
    })
    expect(await getData(store, useGetTokenApprovalsQuery)).toEqual({
      approvals: [solanaApproval],
      incompleteChainIds: [],
    })
    expect(jsonRpcService.getSolanaTokenDelegates).toHaveBeenCalledWith(
      mockSolanaAccount.address,
      mockSolanaMainnetNetwork.chainId,
    )
  })

  it.each([
    ['was rejected', { txStatus: TransactionStatus.Rejected }],
    ['only sends a token', { txType: TransactionType.ERC20Transfer }],
    ['is from a removed account', { fromAccountId: mockEthAccount.accountId }],
  ])('finds nothing in a transaction that %s', async (_, tx) => {
    const { store } = makeStore([{ ...makeApprovalTransaction('0x64'), ...tx }])
    expect(await getData(store, useGetTokenApprovalsQuery)).toEqual({
      approvals: [],
      incompleteChainIds: [],
    })
  })

  it('leaves out an approval that was revoked in another wallet', async () => {
    const { store, jsonRpcService } = makeStore([
      makeApprovalTransaction('0x64'),
    ])
    jsonRpcService.getERC20TokenAllowance = jest
      .fn()
      .mockResolvedValue({ allowance: '0x0' })
    expect(await getData(store, useGetTokenApprovalsQuery)).toEqual({
      approvals: [],
      incompleteChainIds: [],
    })
  })

  it.each([
    ['nothing', ''],
    ['only the balance', '0x64'],
  ])(
    'keeps the last known amount if the token tells %s',
    async (_, balance) => {
      const { store, jsonRpcService } = makeStore([
        makeApprovalTransaction('0x64', 2),
        makeApprovalTransaction('0x0', 1),
      ])
      jsonRpcService.getERC20TokenAllowance = jest.fn().mockResolvedValue({
        allowance: '',
        error: ProviderError.kInternalError,
      })
      jsonRpcService.getERC20TokenBalance = jest
        .fn()
        .mockResolvedValue({ balance })
      expect(await getData(store, useGetTokenApprovalsQuery)).toEqual({
        approvals: [{ ...approval, allowance: '0x64', balance }],
        incompleteChainIds: [mockEthMainnet.chainId],
      })
      // A network that doesn't answer isn't asked once more.
      expect(jsonRpcService.getERC721OwnerOf).toHaveBeenCalledTimes(
        balance ? 1 : 0,
      )
    },
  )

  it('leaves out the approval of an NFT', async () => {
    const { store, jsonRpcService } = makeStore([
      makeApprovalTransaction('0x7'),
    ])
    jsonRpcService.getERC20TokenAllowance = jest
      .fn()
      .mockResolvedValue({ allowance: '' })
    jsonRpcService.getERC721OwnerOf = jest
      .fn()
      .mockResolvedValue({ ownerAddress: mockAccount.address })
    expect(await getData(store, useGetTokenApprovalsQuery)).toEqual({
      approvals: [],
      incompleteChainIds: [],
    })
    expect(jsonRpcService.getERC721OwnerOf).toHaveBeenCalledWith(
      TOKEN,
      '0x7',
      mockEthMainnet.chainId,
    )
  })

  it('leaves out the approval of an NFT that was burned', async () => {
    const { store, jsonRpcService } = makeStore([
      makeApprovalTransaction('0x7'),
    ])
    jsonRpcService.getERC20TokenAllowance = jest.fn().mockResolvedValue({
      allowance: '',
      error: ProviderError.kUnknown,
      errorMessage: 'Execution reverted',
    })
    expect(await getData(store, useGetTokenApprovalsQuery)).toEqual({
      approvals: [],
      incompleteChainIds: [],
    })
  })

  it.each([
    [
      'the accounts change',
      (store: MockStore) =>
        store.dispatch(walletApi.endpoints.invalidateAccountInfos.initiate()),
    ],
    [
      'a transaction is confirmed',
      (store: MockStore) =>
        store.dispatch(
          walletApi.endpoints.transactionStatusChanged.initiate({
            chainId: mockEthMainnet.chainId,
            coinType: BraveWallet.CoinType.ETH,
            fromAccountId: mockAccount.accountId,
            id: 'revocation',
            txStatus: TransactionStatus.Confirmed,
          }),
        ),
    ],
  ])('searches again if %s', async (_, change) => {
    const { store, braveWalletService } = makeStore()
    await getData(store, useGetTokenApprovalsQuery)
    await act(async () => {
      await change(store)
    })
    await waitFor(() =>
      expect(braveWalletService.discoverEthAllowances).toHaveBeenCalledTimes(2),
    )
  })

  it('names the networks that were not searched completely', async () => {
    const { store, braveWalletService, jsonRpcService } = makeStore()
    braveWalletService.discoverEthAllowances = jest.fn().mockResolvedValue({
      allowances: [],
      incompleteChainIds: [
        mockEthMainnet.chainId,
        // The wallet doesn't have this one.
        BraveWallet.CELO_MAINNET_CHAIN_ID,
      ],
    })
    jsonRpcService.getSolanaTokenDelegates = jest.fn().mockResolvedValue({
      delegates: [],
      error: SolanaProviderError.kInternalError,
    })
    expect(await getData(store, useGetTokenApprovalsQuery)).toEqual({
      approvals: [],
      incompleteChainIds: [
        mockEthMainnet.chainId,
        mockSolanaMainnetNetwork.chainId,
      ],
    })
  })
})

describe('revokeTokenApprovals', () => {
  const revoke = async (store: MockStore, approvals: TokenApproval[]) => {
    const { result } = renderHook(
      () => useRevokeTokenApprovalsMutation(),
      renderHookOptionsWithMockStore(store),
    )
    await act(async () => {
      await result.current[0](approvals)
    })
    return result.current[1]
  }

  it('adds a transaction that sets the allowance to nothing', async () => {
    const { store, txService } = makeStore()
    const { isSuccess } = await revoke(store, [
      { ...approval, allowance: '0x32', balance: '0x64' },
    ])
    expect(isSuccess).toBe(true)
    expect(getAPIProxy().ethTxManagerProxy.makeERC20ApproveData) //
      .toHaveBeenCalledWith(SPENDER, '0x0')
    expect(txService.addUnapprovedEvmTransaction).toHaveBeenCalledWith({
      chainId: mockEthMainnet.chainId,
      from: mockAccount.accountId,
      to: TOKEN,
      value: '0x0',
      gasLimit: '',
      data: [1],
      swapInfo: undefined,
    })
  })

  it('skips a permission that was already revoked since the list loaded', async () => {
    const { store, txService, jsonRpcService } = makeStore()
    jsonRpcService.getERC20TokenAllowance = jest.fn().mockResolvedValue({
      allowance: '0x0',
      error: ProviderError.kSuccess,
      errorMessage: '',
    })
    await revoke(store, [{ ...approval, allowance: '0x32', balance: '0x64' }])
    expect(txService.addUnapprovedEvmTransaction).not.toHaveBeenCalled()
  })

  it('refreshes a stale row and continues the remaining ERC-20 revokes', async () => {
    const { store, txService, jsonRpcService, braveWalletService } = makeStore()
    await getData(store, useGetTokenApprovalsQuery)
    jest.mocked(jsonRpcService.getERC20TokenAllowance).mockResolvedValueOnce({
      allowance: '0x0000',
      error: ProviderError.kSuccess,
      errorMessage: '',
    })
    const selected = { ...approval, allowance: '0x32', balance: '0x64' }
    const other = { ...selected, tokenAddress: SPENDER, spenderAddress: TOKEN }
    const { isSuccess } = await revoke(store, [selected, other])
    expect(isSuccess).toBe(true)
    expect(txService.addUnapprovedEvmTransaction).toHaveBeenCalledTimes(1)
    expect(txService.addUnapprovedEvmTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ to: other.tokenAddress }),
    )
    await waitFor(() =>
      expect(braveWalletService.discoverEthAllowances).toHaveBeenCalledTimes(2),
    )
  })

  it.each([
    ['0x12', ProviderError.kInternalError],
    ['invalid', ProviderError.kSuccess],
  ])(
    'rejects an invalid allowance response (%s, %s)',
    async (allowance, error) => {
      const { store, txService, jsonRpcService } = makeStore()
      jsonRpcService.getERC20TokenAllowance = jest.fn().mockResolvedValue({
        allowance,
        error,
        errorMessage: 'invalid',
      })
      const { isError } = await revoke(store, [
        { ...approval, allowance: '0x32', balance: '0x64' },
      ])
      expect(isError).toBe(true)
      expect(txService.addUnapprovedEvmTransaction).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['delegate', [{ ...solanaDelegate, delegate: 'other' }]],
    ['token account', [{ ...solanaDelegate, tokenAccount: 'other' }]],
    ['program', [{ ...solanaDelegate, tokenProgramId: 'other' }]],
    ['mint', [{ ...solanaDelegate, mint: 'other' }]],
    ['owner', []],
  ] as const)(
    'does not queue a revoke for a different Solana %s',
    async (_, delegates) => {
      const { store, txService, jsonRpcService } = makeStore()
      jsonRpcService.getSolanaTokenDelegates = jest.fn().mockResolvedValue({
        delegates,
        error: SolanaProviderError.kSuccess,
        errorMessage: '',
      })
      getAPIProxy().solanaTxManagerProxy.makeTokenProgramRevokeTxData = jest
        .fn()
        .mockResolvedValue({
          txData: mockSolanaTransactionInfo.txDataUnion.solanaTxData,
        })
      txService.addUnapprovedSolanaTransaction = jest
        .fn()
        .mockResolvedValue({ success: true })
      const { isError } = await revoke(store, [solanaApproval])
      expect(isError).toBe(true)
      expect(jsonRpcService.getSolanaTokenDelegates).toHaveBeenCalledWith(
        mockSolanaAccount.address,
        mockSolanaMainnetNetwork.chainId,
      )
      expect(txService.addUnapprovedSolanaTransaction).not.toHaveBeenCalled()
    },
  )

  it('stops a bulk revoke on a failed delegate lookup and refreshes the list', async () => {
    const { store, braveWalletService, jsonRpcService } = makeStore()
    await getData(store, useGetTokenApprovalsQuery)
    jsonRpcService.getSolanaTokenDelegates = jest.fn().mockResolvedValue({
      delegates: [solanaDelegate],
      error: SolanaProviderError.kInternalError,
      errorMessage: 'offline',
    })
    const { solanaTxManagerProxy } = getAPIProxy()
    solanaTxManagerProxy.makeTokenProgramRevokeTxData = jest.fn()
    const { isError } = await revoke(store, [solanaApproval, solanaApproval])
    expect(isError).toBe(true)
    expect(
      solanaTxManagerProxy.makeTokenProgramRevokeTxData,
    ).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(braveWalletService.discoverEthAllowances).toHaveBeenCalledTimes(2),
    )
  })

  it('adds a transaction that frees a token account on Solana', async () => {
    const { store, txService, jsonRpcService } = makeStore()
    jsonRpcService.getSolanaTokenDelegates = jest.fn().mockResolvedValue({
      delegates: [solanaDelegate],
      error: SolanaProviderError.kSuccess,
      errorMessage: '',
    })
    const { solanaTxManagerProxy } = getAPIProxy()
    const txData = mockSolanaTransactionInfo.txDataUnion.solanaTxData
    solanaTxManagerProxy.makeTokenProgramRevokeTxData = jest
      .fn()
      .mockResolvedValue({ txData })
    txService.addUnapprovedSolanaTransaction = jest
      .fn()
      .mockResolvedValue({ success: true })
    const { isSuccess } = await revoke(store, [solanaApproval])
    expect(isSuccess).toBe(true)
    expect(
      solanaTxManagerProxy.makeTokenProgramRevokeTxData,
    ).toHaveBeenCalledWith(
      BraveWallet.SOLANA_TOKEN_PROGRAM_ID,
      'token account',
      'mint',
      mockSolanaAccount.address,
    )
    expect(txService.addUnapprovedSolanaTransaction).toHaveBeenCalledWith(
      txData,
      mockSolanaMainnetNetwork.chainId,
      mockSolanaAccount.accountId,
      null,
    )
  })

  it('returns an error if the token program is unknown', async () => {
    const { store, txService, jsonRpcService } = makeStore()
    jsonRpcService.getSolanaTokenDelegates = jest.fn().mockResolvedValue({
      delegates: [solanaDelegate],
      error: SolanaProviderError.kSuccess,
      errorMessage: '',
    })
    getAPIProxy().solanaTxManagerProxy.makeTokenProgramRevokeTxData = jest
      .fn()
      .mockResolvedValue({ txData: null, errorMessage: 'invalid' })
    txService.addUnapprovedSolanaTransaction = jest.fn()
    const { isError } = await revoke(store, [solanaApproval])
    expect(isError).toBe(true)
    expect(txService.addUnapprovedSolanaTransaction).not.toHaveBeenCalled()
  })

  it('adds none if the wallet refuses the spender', async () => {
    const { store, txService } = makeStore()
    getAPIProxy().ethTxManagerProxy.makeERC20ApproveData = jest
      .fn()
      .mockResolvedValue({ success: false, data: [] })
    const { isError } = await revoke(store, [
      { ...approval, allowance: '0x32', balance: '0x64' },
    ])
    expect(isError).toBe(true)
    expect(txService.addUnapprovedEvmTransaction).not.toHaveBeenCalled()
  })

  it('adds none if the contract has no allowances, like one for NFTs', async () => {
    const { store, jsonRpcService, txService } = makeStore()
    jsonRpcService.getERC20TokenAllowance = jest
      .fn()
      .mockResolvedValue({ allowance: '', errorMessage: 'reverted' })
    const { isError } = await revoke(store, [
      { ...approval, allowance: '0x7', balance: '' },
    ])
    expect(isError).toBe(true)
    expect(txService.addUnapprovedEvmTransaction).not.toHaveBeenCalled()
  })
})

describe('getAccountDelegations', () => {
  it('finds contracts, and names the networks that do not answer', async () => {
    const { store, jsonRpcService } = makeStore()
    jsonRpcService.getCode = jest
      .fn()
      .mockImplementation(async (_address, _coin, chainId) =>
        chainId === FILECOIN_CHAIN_ID
          ? { bytecode: '', error: ProviderError.kInternalError }
          : {
              bytecode: '0xef0100' + SPENDER.slice(2),
              error: ProviderError.kSuccess,
            },
      )
    expect(await getData(store, useGetAccountDelegationsQuery)).toEqual({
      delegations: [
        {
          accountId: mockAccount.accountId,
          chainId: mockEthMainnet.chainId,
          contractAddress: SPENDER,
        },
      ],
      incompleteChainIds: [FILECOIN_CHAIN_ID],
    })
    expect(jsonRpcService.getCode).toHaveBeenCalledWith(
      mockAccount.address,
      BraveWallet.CoinType.ETH,
      mockEthMainnet.chainId,
    )
  })

  it('finds nothing in normal accounts', async () => {
    const { store, jsonRpcService } = makeStore()
    jsonRpcService.getCode = jest
      .fn()
      .mockResolvedValue({ bytecode: '0x', error: ProviderError.kSuccess })
    expect(await getData(store, useGetAccountDelegationsQuery)).toStrictEqual({
      delegations: [],
      incompleteChainIds: [],
    })
  })
})

describe('removeAccountDelegation', () => {
  it.each([true, false])(
    'tells if a transaction was added: %s',
    async (success) => {
      const { store } = makeStore()
      const { ethTxManagerProxy } = getAPIProxy()
      ethTxManagerProxy.addUnapprovedRemoveDelegationTransaction = jest
        .fn()
        .mockResolvedValue({ success })
      const { result } = renderHook(
        () => useRemoveAccountDelegationMutation(),
        renderHookOptionsWithMockStore(store),
      )
      await act(async () => {
        await result.current[0]({
          accountId: mockAccount.accountId,
          chainId: mockEthMainnet.chainId,
          contractAddress: SPENDER,
        })
      })
      expect(result.current[1].isSuccess).toBe(success)
      expect(
        ethTxManagerProxy.addUnapprovedRemoveDelegationTransaction,
      ).toHaveBeenCalledWith(mockEthMainnet.chainId, mockAccount.accountId)
    },
  )
})
