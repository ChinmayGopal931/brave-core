// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { keccakFromString } from 'ethereumjs-util'

// types
import type { EarnOptionId } from '$wallet/options/earn_options'
import type {
  EarnBalance,
  EarnLog,
  SolanaStake,
} from '$wallet/utils/earn_balance_utils'
import type { SolanaStaking } from '$wallet/utils/earn_rate_utils'

// utils
import { encodeWords } from '$wallet/utils/abi_utils'

// mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import { mockValidatorAddress } from './mock-transaction-info'

export const createMockEarnBalance = (
  optionId: EarnOptionId,
  overrides: Partial<EarnBalance> = {},
): EarnBalance => ({
  optionId,
  accountId: (optionId === 'sol' ? mockSolanaAccount : mockAccount).accountId,
  available: '0',
  deposited: '0',
  shares: '0',
  stakes: [],
  ...overrides,
})

export const createMockStake = (
  state: SolanaStake['state'],
  lamports: string,
): SolanaStake => ({
  address: `${state} stake of ${lamports}`,
  validatorAddress: mockValidatorAddress,
  state,
  lamports,
})

/** An event like "Transfer(address,address,uint256)" of a contract. */
export const createMockEarnLog = (
  address: string,
  event: string,
  accounts: string[],
  ...data: string[]
): EarnLog => ({
  address,
  topics: [
    `0x${keccakFromString(event).toString('hex')}`,
    ...accounts.map((account) => encodeWords(account)),
  ],
  data: encodeWords(...data),
})

export const mockStaking: SolanaStaking = {
  validators: [{ address: mockValidatorAddress, commission: 5, rate: 0.05 }],
  secondsUntilNextEpoch: 7200,
  minimumStake: '1000000000',
  accountDeposit: '2282880',
}
