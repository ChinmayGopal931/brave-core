// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// options
import { makeNetworkAsset } from '../options/asset-options'
import { EARN_OPTIONS } from '../options/earn_options'

// utils
import Amount from './amount'
import { computeFiatAmount, getTokenPriceFromRegistry } from './pricing-utils'

const { EvmSimulationAssetKind } = BraveWallet

type Change = BraveWallet.EvmSimulationBalanceChange

const isNft = ({ kind }: Change) =>
  kind === EvmSimulationAssetKind.kErc721
  || kind === EvmSimulationAssetKind.kErc1155

/** What the places on the Earn page give for a deposit, such as aUSDC. */
const findReceiptToken = (
  contractAddress: string,
  network: BraveWallet.NetworkInfo,
): BraveWallet.BlockchainToken | undefined => {
  const receipt = EARN_OPTIONS.find(
    (option) =>
      option.chainId === network.chainId
      && option.receipt?.address.toLowerCase()
        === contractAddress.toLowerCase(),
  )?.receipt
  return (
    receipt && {
      ...makeNetworkAsset(network),
      contractAddress: receipt.address,
      decimals: receipt.decimals,
      isErc20: true,
      logo: receipt.logo,
      name: receipt.name,
      symbol: receipt.symbol,
    }
  )
}

export const findKnownToken = (
  contractAddress: string,
  network: BraveWallet.NetworkInfo,
  knownTokens: BraveWallet.BlockchainToken[],
) =>
  contractAddress
    ? (knownTokens.find(
        (token) =>
          token.chainId === network.chainId
          && token.contractAddress.toLowerCase()
            === contractAddress.toLowerCase(),
      ) ?? findReceiptToken(contractAddress, network))
    : makeNetworkAsset(network)

/**
 * Returns the tokens of all changes, or none if one of them is an NFT or isn't
 * known: a total without it would be wrong.
 */
export const getTokensWithValue = (
  changes: Change[],
  network: BraveWallet.NetworkInfo,
  knownTokens: BraveWallet.BlockchainToken[],
) => {
  const tokens = changes.map((change) =>
    isNft(change)
      ? undefined
      : findKnownToken(change.contractAddress, network, knownTokens),
  )
  return tokens.every((token) => !!token) ? tokens : []
}

/**
 * Compares the value of what arrives and of what leaves. `tokens` belong to
 * `changes`, see `getTokensWithValue`.
 */
export const getValueChange = (
  changes: Change[],
  tokens: BraveWallet.BlockchainToken[],
  spotPrices: BraveWallet.AssetPrice[] | undefined,
) => {
  if (
    !tokens.length
    || tokens.length !== changes.length
    || !tokens.every((token) => getTokenPriceFromRegistry(spotPrices, token))
  ) {
    return undefined
  }
  const sum = (isIncoming: boolean) =>
    changes.reduce(
      (total, change, i) =>
        change.isIncoming === isIncoming
          ? total.plus(
              computeFiatAmount({
                spotPrices,
                value: change.amount,
                token: tokens[i],
              }),
            )
          : total,
      Amount.zero(),
    )
  const incoming = sum(true)
  const outgoing = sum(false)
  const total = incoming.minus(outgoing)
  return {
    total,
    // Only a trade can be a bad one. A payment brings nothing back.
    lossPercentage:
      incoming.gt(0) && outgoing.gt(0) && total.lt(0)
        ? total.div(outgoing).times(-100).toNumber()
        : 0,
  }
}
