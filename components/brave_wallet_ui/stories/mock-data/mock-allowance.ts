// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import { mockUSDCoin } from './mock-asset-options'

export const mockSpenderAddress = '0x1111111111111111111111111111111111111111'

const toTopic = (address: string) => '0x' + address.slice(2).padStart(64, '0')

/** Lets a contract take 2 USDC. */
export const mockAllowance: BraveWallet.AllowanceInfo = {
  chainId: mockUSDCoin.chainId,
  contractAddress: mockUSDCoin.contractAddress,
  approverAddress: toTopic(mockAccount.address),
  spenderAddress: toTopic(mockSpenderAddress),
  amount: '0x1e8480',
}
