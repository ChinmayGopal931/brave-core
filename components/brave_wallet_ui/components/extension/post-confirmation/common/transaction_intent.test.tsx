// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render } from '@testing-library/react'

// Types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'

// Options
import { getEarnOption } from '$wallet/options/earn_options'

// Utils
import { getDepositCall } from '$wallet/utils/earn_transaction_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  mockSpenderAddress, //
} from '$wallet/stories/mock-data/mock-allowance'
import {
  mockUSDCoin, //
} from '$wallet/stories/mock-data/mock-asset-options'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'
import {
  mockShieldDepositTransaction, //
} from '$wallet/stories/mock-data/mock-shielded-balance'
import {
  createMockContractCall, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { TransactionIntent } from './transaction_intent'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const renderIntent = async (transaction: SerializableTransactionInfo) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount],
      networks: [mockEthMainnet],
      userAssets: [mockUSDCoin],
    },
  )
  const { container } = await act(async () =>
    render(
      <TransactionIntent transaction={transaction} />,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return container
}

describe('TransactionIntent', () => {
  const revocation = createMockContractCall(
    { to: mockUSDCoin.contractAddress, value: '0x0', data: [] },
    {
      txType: BraveWallet.TransactionType.ERC20Approve,
      txArgs: [mockSpenderAddress, '0x0'],
    },
  )

  it.each([
    [
      'a revocation',
      revocation,
      `${S.BRAVE_WALLET_TRANSACTION_INTENT_REVOKE_ACCESS} USDC`,
    ],
    [
      'a deposit into the private balance',
      mockShieldDepositTransaction,
      `${S.BRAVE_WALLET_TRANSACTION_INTENT_SHIELD} 100 USDC`,
    ],
    [
      'a deposit from the Earn page',
      createMockContractCall(
        getDepositCall(getEarnOption('usdc'), '5000000', mockAccount.address),
      ),
      `${S.BRAVE_WALLET_EARN_PUT_AMOUNT_INTO} 5 USDC Aave`,
    ],
  ])('says what %s does', async (_, transaction, text) => {
    expect(await renderIntent(transaction)).toHaveTextContent(text)
  })

  it('does not say that a failed revocation took back access', async () => {
    const container = await renderIntent({
      ...revocation,
      txStatus: BraveWallet.TransactionStatus.Error,
    })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_ERROR_ATTEMPTING_TO_TRANSACT,
    )
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_TRANSACTION_INTENT_REVOKE_ACCESS,
    )
  })
})
