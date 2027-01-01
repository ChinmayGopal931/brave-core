// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { mapLimit } from 'async'

// types
import { BraveWallet } from '$wallet/constants/types'
import {
  ACCOUNT_TAG_IDS,
  NETWORK_TAG_IDS,
  WalletApiEndpointBuilderParams,
} from '../api-base.slice'
import type { BaseQueryCache } from '$wallet/common/async/base-query-cache'
import type WalletApiProxy from '$wallet/common/wallet_api_proxy'

// entities
import { networkSelectors } from '../entities/network.entity'

// utils
import { handleEndpointError } from '$wallet/utils/api-utils'
import {
  AccountDelegation,
  getAddressFromTopic,
  getDelegationContract,
  getTokenApprovalKey,
  TokenApproval,
} from '$wallet/utils/approval_utils'
import Amount from '$wallet/utils/amount'
import { sortTransactionByDate } from '$wallet/utils/tx-utils'

const MAX_CONCURRENT_REQUESTS = 5

// A new account or network can have approvals too.
const APPROVALS_TAGS = [
  'TokenApprovals',
  { type: 'AccountInfos', id: ACCOUNT_TAG_IDS.REGISTRY },
  { type: 'Network', id: NETWORK_TAG_IDS.REGISTRY },
] as const

export const approvalsEndpoints = ({
  mutation,
  query,
}: WalletApiEndpointBuilderParams) => {
  return {
    getTokenApprovals: query<TokenApprovals, void>({
      queryFn: async (_arg, { endpoint }, _extraOptions, baseQuery) => {
        try {
          const { cache, data: api } = baseQuery(undefined)
          const { accounts, networks } = await getAccountsAndNetworks(cache)

          const [eth, solana] = await Promise.all([
            getEthTokenApprovals(api, accounts, networks),
            getSolanaTokenApprovals(api, accounts, networks),
          ])

          return {
            data: {
              approvals: [...eth.approvals, ...solana.approvals],
              incompleteChainIds: [
                ...eth.incompleteChainIds,
                ...solana.incompleteChainIds,
              ],
            },
          }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to get token approvals',
            error,
          )
        }
      },
      providesTags: APPROVALS_TAGS,
    }),

    getAccountDelegations: query<AccountDelegations, void>({
      queryFn: async (_arg, { endpoint }, _extraOptions, baseQuery) => {
        try {
          const { cache, data: api } = baseQuery(undefined)
          const { accounts, networks } = await getAccountsAndNetworks(cache)

          const incompleteChainIds = new Set<string>()
          const delegations = await mapLimit(
            getAccountsOnNetworks(accounts, networks, BraveWallet.CoinType.ETH),
            MAX_CONCURRENT_REQUESTS,
            async ({ account, chainId }: AccountOnNetwork) => {
              const { bytecode, error } = await api.jsonRpcService.getCode(
                account.address,
                BraveWallet.CoinType.ETH,
                chainId,
              )
              if (error !== BraveWallet.ProviderError.kSuccess) {
                incompleteChainIds.add(chainId)
              }
              const contractAddress = getDelegationContract(bytecode)
              return contractAddress
                ? { accountId: account.accountId, chainId, contractAddress }
                : undefined
            },
          )

          return {
            data: {
              delegations: delegations.filter((item) => item !== undefined),
              incompleteChainIds: [...incompleteChainIds],
            },
          }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to get account delegations',
            error,
          )
        }
      },
      providesTags: APPROVALS_TAGS,
    }),

    /**
     * Returns the largest possible age of a contract in days, or 0 if it's old
     * or unknown.
     */
    getMaxContractAge: query<number, { address: string; chainId: string }>({
      queryFn: async (
        { address, chainId },
        { endpoint },
        _extraOptions,
        baseQuery,
      ) => {
        try {
          const { jsonRpcService } = baseQuery(undefined).data
          const { maxAgeDays } = await jsonRpcService.getMaxContractAge(
            address,
            chainId,
          )
          return { data: maxAgeDays }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to get the age of a contract',
            error,
          )
        }
      },
    }),

    /** Tells if the allowance of an approval is the ID of an NFT. */
    getIsNftApproval: query<boolean, NftApprovalArgs>({
      queryFn: async (args, { endpoint }, _extraOptions, baseQuery) => {
        try {
          return { data: await isNftApproval(baseQuery(undefined).data, args) }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to get the owner of an NFT',
            error,
          )
        }
      },
    }),

    /** Adds a transaction for every approval. The user must confirm them. */
    revokeTokenApprovals: mutation<boolean, TokenApproval[]>({
      queryFn: async (approvals, { endpoint }, _extraOptions, baseQuery) => {
        try {
          const { data: api } = baseQuery(undefined)
          let allQueued = true
          for (const approval of approvals) {
            const result = approval.solanaDelegate
              ? await addRevokeSolanaDelegateTransaction(
                  api,
                  approval,
                  approval.solanaDelegate,
                )
              : await addRevokeEthAllowanceTransaction(api, approval)
            if (!result) {
              // Already revoked. Continue the other rows of a bulk request.
              allQueued = false
            } else if (!result.success) {
              throw new Error(result.errorMessage)
            }
          }

          return { data: allQueued }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to revoke token approvals',
            error,
          )
        }
      },
      invalidatesTags: (allQueued) =>
        allQueued ? ['Transactions'] : ['Transactions', 'TokenApprovals'],
    }),

    /** Adds a transaction that the user must confirm. */
    removeAccountDelegation: mutation<boolean, AccountDelegation>({
      queryFn: async (
        { accountId, chainId },
        { endpoint },
        _extraOptions,
        baseQuery,
      ) => {
        try {
          const { ethTxManagerProxy } = baseQuery(undefined).data
          const { success, errorMessage } =
            await ethTxManagerProxy.addUnapprovedRemoveDelegationTransaction(
              chainId,
              accountId,
            )
          if (!success) {
            throw new Error(errorMessage)
          }

          return { data: true }
        } catch (error) {
          return handleEndpointError(
            endpoint,
            'Unable to remove an account delegation',
            error,
          )
        }
      },
      invalidatesTags: ['Transactions'],
    }),
  }
}

// internals

interface TokenApprovals {
  approvals: TokenApproval[]
  /** The networks where approvals can be missing. */
  incompleteChainIds: string[]
}

interface AccountDelegations {
  delegations: AccountDelegation[]
  /** The networks where delegations can be missing. */
  incompleteChainIds: string[]
}

type NftApprovalArgs = Pick<
  TokenApproval,
  'allowance' | 'chainId' | 'tokenAddress'
>

interface AccountOnNetwork {
  account: BraveWallet.AccountInfo
  chainId: string
}

async function getAccountsAndNetworks(cache: BaseQueryCache) {
  const { accounts } = await cache.getAllAccounts()
  const networks = networkSelectors.selectVisibleNetworks(
    await cache.getNetworksRegistry(),
  )
  return { accounts, networks }
}

function getAccountsOnNetworks(
  accounts: BraveWallet.AccountInfo[],
  networks: BraveWallet.NetworkInfo[],
  coin: BraveWallet.CoinType,
): AccountOnNetwork[] {
  return accounts
    .filter((account) => account.accountId.coin === coin)
    .flatMap((account) =>
      networks
        .filter((network) => network.coin === coin)
        .map(({ chainId }) => ({ account, chainId })),
    )
}

async function getEthTokenApprovals(
  api: WalletApiProxy,
  accounts: BraveWallet.AccountInfo[],
  networks: BraveWallet.NetworkInfo[],
): Promise<TokenApprovals> {
  const [discovered, { transactionInfos }] = await Promise.all([
    api.braveWalletService.discoverEthAllowances(),
    api.txService.getAllTransactionInfo(BraveWallet.CoinType.ETH, null, null),
  ])

  const approvals = new Map<string, TokenApproval>()
  const addApproval = (
    ownerAddress: string,
    approval: Omit<TokenApproval, 'accountId' | 'balance'>,
  ) => {
    const account = accounts.find(
      ({ address }) => address.toLowerCase() === ownerAddress.toLowerCase(),
    )
    if (account) {
      const newApproval = {
        ...approval,
        accountId: account.accountId,
        balance: '',
      }
      approvals.set(getTokenApprovalKey(newApproval), newApproval)
    }
  }

  for (const allowance of discovered.allowances) {
    addApproval(getAddressFromTopic(allowance.approverAddress), {
      chainId: allowance.chainId,
      tokenAddress: allowance.contractAddress,
      spenderAddress: getAddressFromTopic(allowance.spenderAddress),
      allowance: allowance.amount,
    })
  }
  // Many nodes only search the latest blocks, but the wallet keeps the
  // transactions that it sent.
  for (const tx of sortTransactionByDate(transactionInfos)) {
    if (
      tx.txType === BraveWallet.TransactionType.ERC20Approve
      && tx.txStatus === BraveWallet.TransactionStatus.Confirmed
    ) {
      const [spenderAddress, allowance] = tx.txArgs
      addApproval(tx.fromAccountId.address, {
        chainId: tx.chainId,
        tokenAddress: tx.effectiveRecipient ?? '',
        spenderAddress,
        allowance,
      })
    }
  }

  // The search also covers networks that the user hid or never added.
  const incompleteChainIds = new Set(
    discovered.incompleteChainIds.filter((id) =>
      networks.some(({ chainId }) => chainId === id),
    ),
  )
  const currentApprovals = await mapLimit(
    [...approvals.values()],
    MAX_CONCURRENT_REQUESTS,
    async (approval: TokenApproval) => {
      const { chainId, tokenAddress, spenderAddress } = approval
      const ownerAddress = approval.accountId.address
      const [{ allowance, errorMessage }, { balance }] = await Promise.all([
        api.jsonRpcService.getERC20TokenAllowance(
          tokenAddress,
          ownerAddress,
          spenderAddress,
          chainId,
        ),
        api.jsonRpcService.getERC20TokenBalance(
          tokenAddress,
          ownerAddress,
          chainId,
        ),
      ])
      if (allowance) {
        return { ...approval, allowance, balance }
      }
      // A contract without allowances is no ERC-20 token.
      const isRefused = /revert/i.test(errorMessage)
      if (isRefused || (balance && (await isNftApproval(api, approval)))) {
        return undefined
      }
      // Better to show a permission that is gone than to hide one.
      incompleteChainIds.add(chainId)
      return { ...approval, balance }
    },
  )
  return {
    approvals: currentApprovals
      .filter((approval) => approval !== undefined)
      .filter(({ allowance }) => !new Amount(allowance).isZero()),
    incompleteChainIds: [...incompleteChainIds],
  }
}

/** NFTs are approved with the same function. The amount is then the NFT's ID. */
async function isNftApproval(
  api: WalletApiProxy,
  { chainId, tokenAddress, allowance }: NftApprovalArgs,
) {
  const { ownerAddress } = await api.jsonRpcService.getERC721OwnerOf(
    tokenAddress,
    allowance,
    chainId,
  )
  return !!ownerAddress
}

async function getSolanaTokenApprovals(
  api: WalletApiProxy,
  accounts: BraveWallet.AccountInfo[],
  networks: BraveWallet.NetworkInfo[],
): Promise<TokenApprovals> {
  const incompleteChainIds = new Set<string>()
  const approvals = await mapLimit(
    getAccountsOnNetworks(accounts, networks, BraveWallet.CoinType.SOL),
    MAX_CONCURRENT_REQUESTS,
    async ({ account, chainId }: AccountOnNetwork) => {
      const { delegates, error } =
        await api.jsonRpcService.getSolanaTokenDelegates(
          account.address,
          chainId,
        )
      if (error !== BraveWallet.SolanaProviderError.kSuccess) {
        incompleteChainIds.add(chainId)
      }
      return delegates.map((solanaDelegate) => ({
        accountId: account.accountId,
        chainId,
        tokenAddress: solanaDelegate.mint,
        spenderAddress: solanaDelegate.delegate,
        allowance: solanaDelegate.delegatedAmount,
        balance: solanaDelegate.balance,
        solanaDelegate,
      }))
    },
  )
  return {
    approvals: approvals.flat(),
    incompleteChainIds: [...incompleteChainIds],
  }
}

async function addRevokeEthAllowanceTransaction(
  api: WalletApiProxy,
  { accountId, chainId, tokenAddress, spenderAddress }: TokenApproval,
) {
  // Only an ERC-20 token answers. On an NFT contract, this transaction would
  // give access to the NFT with the ID 0.
  const { allowance, error, errorMessage } =
    await api.jsonRpcService.getERC20TokenAllowance(
      tokenAddress,
      accountId.address,
      spenderAddress,
      chainId,
    )
  if (
    error !== BraveWallet.ProviderError.kSuccess
    || !/^(0x[0-9a-f]+|[0-9]+)$/i.test(allowance)
  ) {
    return { success: false, errorMessage }
  }
  if (new Amount(allowance).isZero()) {
    return undefined
  }

  // Fails for an address that is on the sanctions list.
  const { success, data } = await api.ethTxManagerProxy.makeERC20ApproveData(
    spenderAddress,
    '0x0',
  )
  if (!success) {
    return { success, errorMessage: 'Failed making ERC20 approve data' }
  }
  return api.txService.addUnapprovedEvmTransaction({
    chainId,
    from: accountId,
    to: tokenAddress,
    value: '0x0',
    gasLimit: '',
    data,
    swapInfo: undefined,
  })
}

async function addRevokeSolanaDelegateTransaction(
  api: WalletApiProxy,
  { accountId, chainId, tokenAddress, spenderAddress }: TokenApproval,
  delegate: BraveWallet.SolanaTokenDelegate,
) {
  // Revoke acts on a token account's current delegate, not a specific spender.
  const current = await api.jsonRpcService.getSolanaTokenDelegates(
    accountId.address,
    chainId,
  )
  if (current.error !== BraveWallet.SolanaProviderError.kSuccess) {
    return { success: false, errorMessage: current.errorMessage }
  }
  if (
    !current.delegates.some(
      (item) =>
        item.tokenAccount === delegate.tokenAccount
        && item.tokenProgramId === delegate.tokenProgramId
        && item.mint === tokenAddress
        && item.delegate === spenderAddress,
    )
  ) {
    return { success: false, errorMessage: 'Solana delegation changed' }
  }
  const { txData, errorMessage } =
    await api.solanaTxManagerProxy.makeTokenProgramRevokeTxData(
      delegate.tokenProgramId,
      delegate.tokenAccount,
      tokenAddress,
      accountId.address,
    )
  if (!txData) {
    return { success: false, errorMessage }
  }
  return api.txService.addUnapprovedSolanaTransaction(
    txData,
    chainId,
    accountId,
    null,
  )
}
