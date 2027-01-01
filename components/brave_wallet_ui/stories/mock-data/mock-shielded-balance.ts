// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import { mockAccount } from '$wallet/common/constants/mocks'

// utils
import { hexStrToNumberArray } from '$wallet/utils/hex-utils'
import { PRIVACY_POOLS } from '$wallet/utils/shield_utils'

// mocks
import { createMockContractCall } from './mock-transaction-info'

const { entrypoint, usdc, usdcPool } =
  PRIVACY_POOLS[BraveWallet.MAINNET_CHAIN_ID]!

export const mockShieldedBalance: BraveWallet.ShieldedBalance = {
  chainId: BraveWallet.MAINNET_CHAIN_ID,
  totals: { ready: '99500000', waiting: '0' },
  minimumDeposit: '10000000',
  depositFeeBps: 50,
  notes: [
    {
      value: '99500000',
      isApproved: true,
      deposit: 0,
      depositor: mockAccount.address,
    },
  ],
}

/** Puts 100 USDC into the private balance. */
export const mockShieldDeposit: BraveWallet.ShieldTransaction = {
  to: entrypoint,
  data: hexStrToNumberArray(
    '0x0efe6a8b'
      + usdc.slice(2).padStart(64, '0')
      + (100_000_000).toString(16).padStart(64, '0')
      + '1'.repeat(64),
  ),
}

export const mockShieldDepositTransaction = createMockContractCall(
  { ...mockShieldDeposit, value: '0x0' },
  { id: 'shield-deposit-tx' },
)

/** Takes 99.5 USDC back from the pool. */
export const mockShieldExitTransaction = createMockContractCall(
  {
    to: usdcPool,
    data: hexStrToNumberArray(
      '0x71235b34'
        + '1'.repeat(640)
        + (99_500_000).toString(16).padStart(64, '0')
        + '1'.repeat(64),
    ),
    value: '0x0',
  },
  { id: 'shield-exit-tx' },
)
