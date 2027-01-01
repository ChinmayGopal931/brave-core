// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'
import type WalletApiProxy from '$wallet/common/wallet_api_proxy'
import type { SolanaStake } from '$wallet/utils/earn_balance_utils'

// options
import { EarnOptionId, getEarnOption } from '$wallet/options/earn_options'

// utils
import {
  EarnAction,
  EarnCall,
  getDepositCall,
  getWithdrawCall,
  SELECTORS,
} from '$wallet/utils/earn_transaction_utils'
import { callContract } from './earn_network'
import { addEvmTransactions } from '../add_evm_transactions'

// 1,000,000. The network can't estimate a deposit before it has the approval.
// The first one with Aave needs about 450,000 where new storage costs more, as
// on Sepolia.
const DEPOSIT_GAS_LIMIT = '0xf4240'

/** A deposit or a withdrawal that the user wants to make. */
export interface EarnRequest {
  type: EarnAction['type']
  optionId: EarnOptionId
  accountId: BraveWallet.AccountId
  /** Everything if there is none. */
  amount?: string
  validatorAddress?: string
  stake?: SolanaStake
}

export const addEarnTransactions = (
  api: WalletApiProxy,
  request: EarnRequest,
) =>
  getEarnOption(request.optionId).placeId === 'solana'
    ? addSolanaTransaction(api, request)
    : addEthTransactions(api, request)

async function addEthTransactions(api: WalletApiProxy, request: EarnRequest) {
  const { chainId } = getEarnOption(request.optionId)
  const calls = await getEthCalls(api, request)
  await addEvmTransactions(
    api.txService,
    calls.map(({ data, gasLimit, to, value }) => ({
      chainId,
      from: request.accountId,
      to,
      value,
      gasLimit: gasLimit ?? '',
      data,
      swapInfo: undefined,
    })),
  )
}

/** The calls depend on each other, so the user has to confirm them in order. */
async function getEthCalls(
  api: WalletApiProxy,
  { accountId: { address }, amount, optionId, type }: EarnRequest,
): Promise<Array<EarnCall & { gasLimit?: string }>> {
  const option = getEarnOption(optionId)

  if (type !== 'deposit') {
    const shares = await callContract(
      api,
      option,
      option.receipt?.address ?? '',
      SELECTORS.balanceOf,
      address,
    )
    return [getWithdrawCall(option, amount, address, shares)]
  }

  if (!amount) {
    throw new Error('A deposit needs an amount')
  }
  const deposit = getDepositCall(option, amount, address)
  if (!option.assetAddress) {
    return [deposit]
  }

  const { allowance, error, errorMessage } =
    await api.jsonRpcService.getERC20TokenAllowance(
      option.assetAddress,
      address,
      deposit.to,
      option.chainId,
    )
  if (error !== BraveWallet.ProviderError.kSuccess) {
    throw new Error(errorMessage)
  }
  if (BigInt(allowance) >= BigInt(amount)) {
    return [deposit]
  }

  // USDT only takes a new approval if there is none.
  const needsReset = option.id === 'usdt' && BigInt(allowance) > BigInt(0)
  const approvals = await Promise.all(
    (needsReset ? ['0', amount] : [amount]).map(async (approved) => {
      const { data, success } =
        await api.ethTxManagerProxy.makeERC20ApproveData(
          deposit.to,
          `0x${BigInt(approved).toString(16)}`,
        )
      if (!success) {
        throw new Error('Unable to make the data of an approval')
      }
      return { to: option.assetAddress, value: '0x0', data }
    }),
  )
  return [...approvals, { ...deposit, gasLimit: DEPOSIT_GAS_LIMIT }]
}

async function addSolanaTransaction(
  api: WalletApiProxy,
  { accountId, amount, optionId, stake, type, validatorAddress }: EarnRequest,
) {
  const { chainId } = getEarnOption(optionId)
  const { address } = accountId
  const { solanaTxManagerProxy } = api
  const getTxData = () => {
    if (type === 'deposit' && amount && validatorAddress) {
      return solanaTxManagerProxy.makeStakeTxData(
        address,
        validatorAddress,
        BigInt(amount),
      )
    }
    if (type === 'stop' && stake) {
      return solanaTxManagerProxy.makeDeactivateStakeTxData(
        address,
        stake.address,
      )
    }
    if (type === 'withdraw' && stake) {
      return solanaTxManagerProxy.makeWithdrawStakeTxData(
        address,
        stake.address,
        BigInt(stake.lamports),
      )
    }
    throw new Error('The request is incomplete')
  }
  const { errorMessage, txData } = await getTxData()
  if (!txData) {
    throw new Error(errorMessage)
  }
  const result = await api.txService.addUnapprovedSolanaTransaction(
    txData,
    chainId,
    accountId,
    null,
  )
  if (!result.success) {
    throw new Error(result.errorMessage)
  }
}
