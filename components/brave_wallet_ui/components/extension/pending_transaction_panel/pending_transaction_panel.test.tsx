// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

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
  createMockContractCall,
  mockedErc20ApprovalTransaction,
} from '$wallet/stories/mock-data/mock-transaction-info'
import {
  mockUniswapOriginInfo, //
} from '$wallet/stories/mock-data/mock-origin-info'
import {
  mockShieldDepositTransaction,
  mockShieldExitTransaction,
} from '$wallet/stories/mock-data/mock-shielded-balance'

// Components
import { PendingTransactionPanel } from './pending_transaction_panel'

jest.mock('../allow_spend_panel/allow_spend_panel', () => ({
  AllowSpendPanel: () => 'allow',
}))
jest.mock('../confirm_earn_panel/confirm_earn_panel', () => ({
  ConfirmEarnPanel: () => 'earn',
}))
jest.mock('../confirm_revoke_panel/confirm_revoke_panel', () => ({
  ConfirmRevokePanel: () => 'revoke',
}))
jest.mock('../confirm_shield_exit_panel/confirm_shield_exit_panel', () => ({
  ConfirmShieldExitPanel: () => 'take back',
}))
jest.mock('../confirm_shield_panel/confirm_shield_panel', () => ({
  ConfirmShieldPanel: () => 'shield',
}))

const renderPanel = (tx: Partial<SerializableTransactionInfo>) =>
  act(async () =>
    render(
      <PendingTransactionPanel
        selectedPendingTransaction={{
          ...mockedErc20ApprovalTransaction,
          txArgs: ['0x1111111111111111111111111111111111111111', '0x0'],
          ...tx,
        }}
      />,
      renderComponentOptionsWithMockStore(createMockStore({}, {})),
    ),
  )

describe('PendingTransactionPanel', () => {
  it('calls it a revocation if the wallet sets an approval to 0', async () => {
    await renderPanel({ dappOriginInfo: undefined })
    expect(screen.getByText('revoke')).toBeInTheDocument()
  })

  it('does not call it a revocation if a site approves 0', async () => {
    // It can also give access to the NFT with the ID 0.
    await renderPanel({ dappOriginInfo: mockUniswapOriginInfo })
    expect(screen.getByText('allow')).toBeInTheDocument()
  })

  it('calls it a revocation if a contract leaves an account', async () => {
    await renderPanel({
      dappOriginInfo: undefined,
      txType: BraveWallet.TransactionType.EthRemoveDelegation,
      txArgs: [],
    })
    expect(screen.getByText('revoke')).toBeInTheDocument()
  })

  it.each([
    ['shield', mockShieldDepositTransaction],
    ['take back', mockShieldExitTransaction],
    [
      'earn',
      createMockContractCall(
        getDepositCall(getEarnOption('usdc'), '5000000', mockAccount.address),
      ),
    ],
  ])('explains a deposit with its own panel: %s', async (panel, tx) => {
    await renderPanel(tx)
    expect(screen.getByText(panel)).toBeInTheDocument()
  })
})
