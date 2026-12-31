// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'
import type WalletApiProxy from '$wallet/common/wallet_api_proxy'

// constants
import {
  NATIVE_EVM_ASSET_CONTRACT_ADDRESS, //
} from '$wallet/common/constants/magics'

// options
import {
  EARN_OPTIONS,
  EarnOption,
  EarnOptionId,
  getEarnOption,
} from '$wallet/options/earn_options'

// utils
import {
  EarnBalance,
  EarnLog,
  parseSolanaStake,
  SolanaStakeAccount,
  sumEarnMoves,
} from '$wallet/utils/earn_balance_utils'
import { SELECTORS } from '$wallet/utils/earn_transaction_utils'
import {
  callContract,
  readFromNetwork,
  STAKE_ACCOUNT_SIZE,
} from './earn_network'

// Where a stake account keeps the address that may withdraw from it.
const STAKE_ACCOUNT_WITHDRAWER_OFFSET = 44

export async function getEthBalances(
  api: WalletApiProxy,
  accountId: BraveWallet.AccountId,
): Promise<EarnBalance[]> {
  const options = EARN_OPTIONS.filter(({ placeId }) => placeId !== 'solana')
  const addresses = options.flatMap(({ assetAddress, receipt }) => [
    assetAddress || NATIVE_EVM_ASSET_CONTRACT_ADDRESS,
    ...(receipt ? [receipt.address] : []),
  ])
  const { balances, error, errorMessage } =
    await api.jsonRpcService.getERC20TokenBalances(
      [...new Set(addresses)],
      accountId.address,
      BraveWallet.MAINNET_CHAIN_ID,
    )
  if (error !== BraveWallet.ProviderError.kSuccess) {
    throw new Error(errorMessage)
  }
  const getBalance = (address: string) => {
    const balance = balances.find(
      ({ contractAddress }) =>
        contractAddress.toLowerCase() === address.toLowerCase(),
    )?.balance
    if (!balance) {
      throw new Error(`Unable to get the balance of ${address}`)
    }
    return BigInt(balance).toString()
  }

  return Promise.all(
    options.map(async (option) => {
      const { assetAddress, paysBackAs, receipt } = option
      const held = receipt && !paysBackAs ? getBalance(receipt.address) : '0'
      return {
        optionId: option.id,
        accountId,
        available: getBalance(
          assetAddress || NATIVE_EVM_ASSET_CONTRACT_ADDRESS,
        ),
        stakes: [],
        ...(held === '0'
          ? { deposited: '0', shares: '0' }
          : await getDeposit(api, option, accountId.address, held)),
      }
    }),
  )
}

async function getDeposit(
  api: WalletApiProxy,
  option: EarnOption,
  address: string,
  held: string,
) {
  const read = async (selector: string, arg: string) =>
    BigInt(
      await callContract(
        api,
        option,
        option.receipt?.address ?? '',
        selector,
        arg,
      ),
    ).toString()
  // The balance of sUSDS stays the same, only its value grows.
  return option.placeId === 'sky'
    ? { deposited: await read(SELECTORS.convertToAssets, held), shares: held }
    : {
        deposited: held,
        shares: await read(
          option.placeId === 'lido'
            ? SELECTORS.sharesOf
            : SELECTORS.scaledBalanceOf,
          address,
        ),
      }
}

export async function getEarnMoves(
  api: WalletApiProxy,
  optionId: EarnOptionId,
  address: string,
  txHashes: string[],
) {
  const option = getEarnOption(optionId)
  const receipts = await Promise.all(
    txHashes.map((hash) =>
      readFromNetwork<{ logs: EarnLog[] }>(
        api,
        option,
        'eth_getTransactionReceipt',
        [hash],
      ),
    ),
  )
  return sumEarnMoves(
    option.receipt?.address ?? '',
    address,
    receipts.flatMap(({ logs }) => logs),
  )
}

export async function getSolanaBalances(
  api: WalletApiProxy,
  accountId: BraveWallet.AccountId,
): Promise<EarnBalance[]> {
  const option = getEarnOption('sol')
  const [{ balance, error, errorMessage }, { epoch }, stakeAccounts] =
    await Promise.all([
      api.jsonRpcService.getSolanaBalance(accountId.address, option.chainId),
      readFromNetwork<{ epoch: number }>(api, option, 'getEpochInfo', [
        { commitment: 'confirmed' },
      ]),
      readFromNetwork<SolanaStakeAccount[]>(api, option, 'getProgramAccounts', [
        BraveWallet.SOLANA_STAKE_PROGRAM_ID,
        {
          commitment: 'confirmed',
          encoding: 'jsonParsed',
          filters: [
            { dataSize: STAKE_ACCOUNT_SIZE },
            {
              memcmp: {
                offset: STAKE_ACCOUNT_WITHDRAWER_OFFSET,
                bytes: accountId.address,
              },
            },
          ],
        },
      ]),
    ])
  if (error !== BraveWallet.SolanaProviderError.kSuccess) {
    throw new Error(errorMessage)
  }
  const stakes = stakeAccounts.map((stakeAccount) =>
    parseSolanaStake(stakeAccount, epoch),
  )
  const deposited = stakes
    .reduce((sum, { lamports }) => sum + BigInt(lamports), BigInt(0))
    .toString()
  return [
    {
      optionId: option.id,
      accountId,
      available: balance.toString(),
      deposited,
      shares: '0',
      stakes,
    },
  ]
}
