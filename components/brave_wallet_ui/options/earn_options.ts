// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// constants
import { MAINNET_USDC_CONTRACT_ADDRESS } from '../common/constants/magics'

/** Who pays for a deposit. */
export type EarnPlaceId = 'aave' | 'lido' | 'sky' | 'solana'

export const EARN_PLACES: Record<EarnPlaceId, { name: string; url: string }> = {
  aave: { name: 'Aave', url: 'https://aave.com' },
  lido: { name: 'Lido', url: 'https://lido.fi' },
  sky: { name: 'Sky', url: 'https://sky.money' },
  solana: { name: 'Solana', url: 'https://solana.com/staking' },
}

/** The token that stands for a deposit. */
export interface EarnReceipt {
  address: string
  logo: string
  name: string
  symbol: string
  decimals: number
}

export type EarnOptionId = 'eth' | 'sol' | 'usdc' | 'usdt' | 'usds' | 'dai'

/** A coin, and the place where it can earn. */
export interface EarnOption {
  id: EarnOptionId
  placeId: EarnPlaceId
  coin: BraveWallet.CoinType
  chainId: string
  name: string
  symbol: string
  decimals: number
  /** Empty for the coin of the network. */
  assetAddress: string
  /** Stays in the account to pay the network. Only for the coin of a network. */
  feeReserve?: string
  /** Takes the deposits. Empty for Solana. */
  contractAddress: string
  /** Who runs that contract, if it isn't the place itself. */
  intermediary?: string
  /** What the user holds while the coins earn. There is none for Solana. */
  receipt?: EarnReceipt
  /** The id of another option, if the user gets back its coin. */
  paysBackAs?: EarnOptionId
}

const ETHEREUM = {
  coin: BraveWallet.CoinType.ETH,
  chainId: BraveWallet.MAINNET_CHAIN_ID,
}
const LOGOS_URL = 'https://coin-images.coingecko.com/coins/images'
const AAVE_POOL_ADDRESS = '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2'
const STETH_ADDRESS = '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84'
const SUSDS_ADDRESS = '0xa3931d71877C0E7a3148CB7Eb4463524FEc27fbD'
// Changes DAI to USDS, one to one, and saves it for the user.
const SPARK_MIGRATION_ADDRESS = '0xf86141a5657Cf52AEB3E30eBccA5Ad3a8f714B89'

const USDS_OPTION: EarnOption = {
  ...ETHEREUM,
  id: 'usds',
  placeId: 'sky',
  name: 'USDS',
  symbol: 'USDS',
  decimals: 18,
  assetAddress: '0xdC035D45d973E3EC169d2276DDab16f1e407384F',
  contractAddress: SUSDS_ADDRESS,
  receipt: {
    address: SUSDS_ADDRESS,
    logo: `${LOGOS_URL}/52721/large/sUSDS_Coin.png`,
    name: 'Savings USDS',
    symbol: 'sUSDS',
    decimals: 18,
  },
}

/** Every place has to pass the rules that the page of this feature lists. */
export const EARN_OPTIONS: EarnOption[] = [
  {
    ...ETHEREUM,
    id: 'eth',
    placeId: 'lido',
    name: 'Ethereum',
    symbol: 'ETH',
    decimals: 18,
    assetAddress: '',
    feeReserve: '2000000000000000',
    contractAddress: STETH_ADDRESS,
    receipt: {
      address: STETH_ADDRESS,
      logo: `${LOGOS_URL}/13442/large/steth_logo.png`,
      name: 'Lido Staked Ether',
      symbol: 'stETH',
      decimals: 18,
    },
  },
  {
    coin: BraveWallet.CoinType.SOL,
    chainId: BraveWallet.SOLANA_MAINNET,
    id: 'sol',
    placeId: 'solana',
    name: 'Solana',
    symbol: 'SOL',
    decimals: 9,
    assetAddress: '',
    feeReserve: '5000000',
    contractAddress: '',
  },
  {
    ...ETHEREUM,
    id: 'usdc',
    placeId: 'aave',
    name: 'USDC',
    symbol: 'USDC',
    decimals: 6,
    assetAddress: MAINNET_USDC_CONTRACT_ADDRESS,
    contractAddress: AAVE_POOL_ADDRESS,
    receipt: {
      address: '0x98C23E9d8f34FEFb1B7BD6a91B7FF122F4e16F5c',
      logo: `${LOGOS_URL}/32847/large/usdc_%281%29.png`,
      name: 'Aave USDC',
      symbol: 'aUSDC',
      decimals: 6,
    },
  },
  {
    ...ETHEREUM,
    id: 'usdt',
    placeId: 'aave',
    name: 'Tether',
    symbol: 'USDT',
    decimals: 6,
    assetAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    contractAddress: AAVE_POOL_ADDRESS,
    receipt: {
      address: '0x23878914EFE38d27C4D67Ab83ed1b93A74D4086a',
      logo: `${LOGOS_URL}/32884/large/USDT.PNG`,
      name: 'Aave USDT',
      symbol: 'aUSDT',
      decimals: 6,
    },
  },
  USDS_OPTION,
  {
    ...USDS_OPTION,
    id: 'dai',
    name: 'Dai',
    symbol: 'DAI',
    assetAddress: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
    contractAddress: SPARK_MIGRATION_ADDRESS,
    intermediary: 'Spark',
    paysBackAs: USDS_OPTION.id,
  },
]

export const getEarnOption = (optionId: EarnOptionId): EarnOption =>
  EARN_OPTIONS.find(({ id }) => id === optionId)!
