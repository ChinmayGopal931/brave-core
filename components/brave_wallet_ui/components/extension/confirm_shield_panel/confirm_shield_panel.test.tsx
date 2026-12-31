// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render, within } from '@testing-library/react'

// Types
import { BraveWallet } from '$wallet/constants/types'

// Hooks
import {
  useShieldedBalance, //
} from '$wallet/common/hooks/use_shielded_balance'

// Utils
import { getAPIProxy } from '../../../common/async/bridge'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import { PRIVACY_POOLS_ADDRESS } from '$wallet/utils/shield_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { MAINNET_USDC_CONTRACT_ADDRESS } from '$wallet/common/constants/magics'
import { mockAccount } from '$wallet/common/constants/mocks'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'
import {
  mockShieldDepositTransaction,
  mockShieldedBalance,
} from '$wallet/stories/mock-data/mock-shielded-balance'

// Components
import { ConfirmShieldPanel } from './confirm_shield_panel'

jest.mock('$wallet/common/hooks/use_shielded_balance')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const renderPanel = async (
  balance?: BraveWallet.ShieldedBalance,
  allowance = '0x5f5e100',
) => {
  jest
    .mocked(useShieldedBalance)
    .mockReturnValue({ balance, isUnavailable: false, refresh: jest.fn() })
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount],
      networks: [mockEthMainnet],
      transactionInfos: [deserializeTransaction(mockShieldDepositTransaction)],
    },
  )
  const { jsonRpcService } = getAPIProxy()
  jsonRpcService.getERC20TokenAllowance = jest.fn().mockResolvedValue({
    allowance,
    error: BraveWallet.ProviderError.kSuccess,
    errorMessage: '',
  })
  const { container, findByText } = render(
    <ConfirmShieldPanel />,
    renderComponentOptionsWithMockStore(store),
  )
  await findByText('100 USDC')
  return container
}

describe('ConfirmShieldPanel', () => {
  it('shows what the transaction does', async () => {
    const container = await renderPanel(mockShieldedBalance)
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_CONFIRM_DESCRIPTION} ${mockAccount.name}`,
    )
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_CONTRACT}Privacy Pools`,
    )
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_POOL_FEE}0.5 USDC`,
    )
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_ADDED_AMOUNT}99.5 USDC`,
    )
  })

  it.each([
    ['0x5f5e0ff', 1],
    ['0x5f5e100', 0],
  ])(
    'needs an approval for the whole deposit: %s',
    async (allowance, errorCount) => {
      const container = await renderPanel(mockShieldedBalance, allowance)
      expect(
        getAPIProxy().jsonRpcService.getERC20TokenAllowance,
      ).toHaveBeenCalledWith(
        MAINNET_USDC_CONTRACT_ADDRESS,
        mockAccount.address,
        PRIVACY_POOLS_ADDRESS,
        BraveWallet.MAINNET_CHAIN_ID,
      )
      expect(
        within(container).queryAllByText(S.BRAVE_WALLET_APPROVAL_MISSING_ERROR),
      ).toHaveLength(errorCount)
    },
  )

  it("doesn't leave out a fee that is still unknown", async () => {
    const container = await renderPanel()
    expect(container).toHaveTextContent(S.BRAVE_WALLET_PRIVATE_BALANCE_POOL_FEE)
    expect(container).not.toHaveTextContent('0.5 USDC')
  })
})
