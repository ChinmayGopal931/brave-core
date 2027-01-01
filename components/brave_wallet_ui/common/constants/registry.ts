// Copyright (c) 2021 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { BraveWallet } from '../../constants/types'

export const SwapExchangeProxy = '0xdef1c0ded9bec7f1a1670819833240f027b25eff'
export const LiFiExchangeProxy = '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae'

export const BatRewardsContractAddress = BraveWallet.BAT_TOKEN_CONTRACT_ADDRESS

export const PrivacyPoolsName = 'Privacy Pools'

export default {
  [SwapExchangeProxy]: '0x Exchange Proxy',
  [LiFiExchangeProxy]: 'Li.Fi Exchange Proxy',
  '0x000000000022d473030f116ddee9f6b43ac78ba3': 'Uniswap Permit2',
  '0x6818809eefce719e480a7526d76bd3e561526b46': PrivacyPoolsName,
  '0x34a2068192b1297f2a7f85d7d8cde66f8f0921cb': PrivacyPoolsName,
  '0x66a9893cc07d91d95644aedd05d03f95e1dba8af': 'Uniswap Universal Router',
  '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': 'Uniswap Swap Router',
  '0xe592427a0aece92de3edee1f18e0157c05861564': 'Uniswap V3 Router',
  '0x7a250d5630b4cf539739df2c5dacb4c659f2488d': 'Uniswap V2 Router',
  '0x111111125421ca6dc452d289314280a0f8842a65': '1inch Router',
  '0xc92e8bdf79f0507f65a392b0ab4667716bfe0110': 'CoW Swap',
  '0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2': 'Aave Pool',
  '0xae7ab96520de3a18e5e111b5eaab095312d7fe84': 'Lido',
  '0xa3931d71877c0e7a3148cb7eb4463524fec27fbd': 'Sky Savings',
  '0xf86141a5657cf52aeb3e30ebcca5ad3a8f714b89': 'Spark Migration',
  '0x1e0049783f008a0085193e00003d00cd54003c71': 'OpenSea',
}
