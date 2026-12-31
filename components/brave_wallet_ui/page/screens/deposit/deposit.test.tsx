// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import { getAssetIdKey } from '$wallet/utils/asset-utils'
import { makeDepositAccountRoute } from '$wallet/utils/routes-utils'
import { clickButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockSolanaAccount,
  mockZecAccount,
  mockZecMainnetNetwork,
} from '$wallet/common/constants/mocks'
import { mockZecToken } from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockShieldedZCashAccountInfo, //
} from '$wallet/stories/mock-data/mock-zcash-account-info'

// components
import { Deposit } from './deposit'

const renderDeposit = async (
  renewShieldedAddress: jest.Mock,
  isShielded = true,
) => {
  const store = createMockStore(
    { walletStateOverride: { isZCashShieldedTransactionsEnabled: true } },
    {
      accountInfos: [mockAccount, mockSolanaAccount, mockZecAccount],
      networks: [mockZecMainnetNetwork],
      userAssets: [mockZecToken],
    },
  )
  Object.assign(getAPIProxy().zcashWalletService, {
    getZCashAccountInfo: async () => ({
      accountInfo: {
        ...mockShieldedZCashAccountInfo,
        ...(!isShielded && { accountShieldBirthday: undefined }),
      },
    }),
    renewShieldedAddress,
  })
  await act(async () =>
    render(
      <MemoryRouter
        initialEntries={[makeDepositAccountRoute(getAssetIdKey(mockZecToken))]}
      >
        <Deposit />
      </MemoryRouter>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
}

const makeAnswer = (orchardAddress: string, unifiedAddress = '') => ({
  accountInfo: {
    ...mockShieldedZCashAccountInfo,
    orchardAddress,
    unifiedAddress,
  },
})

describe('Deposit', () => {
  it('shows a new address of a shielded account each time', async () => {
    await renderDeposit(
      jest
        .fn()
        .mockResolvedValueOnce(makeAnswer('u1-first'))
        .mockResolvedValueOnce(makeAnswer('u1-second')),
    )
    expect(screen.getByText('u1-first')).toBeVisible()

    await clickButton(S.BRAVE_WALLET_NEW_SHIELDED_ADDRESS)
    expect(screen.getByText('u1-second')).toBeVisible()
  })

  it('shows a new unified address too', async () => {
    await renderDeposit(
      jest.fn().mockResolvedValue(makeAnswer('u1-first', 'u1-new-unified')),
    )
    await act(async () => screen.getByText(S.BRAVE_WALLET_UNIFIED).click())
    expect(screen.getByText('u1-new-unified')).toBeVisible()
  })

  it('offers a new address only for the shielded one', async () => {
    await renderDeposit(jest.fn().mockResolvedValue(makeAnswer('u1-first')))
    expect(screen.getByText(S.BRAVE_WALLET_NEW_SHIELDED_ADDRESS)).toBeVisible()

    await act(async () => screen.getByText(S.BRAVE_WALLET_TRANSPARENT).click())
    expect(screen.queryByText(S.BRAVE_WALLET_NEW_SHIELDED_ADDRESS)).toBeNull()
  })

  it('shows the current address if there is no new one', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    await renderDeposit(jest.fn().mockResolvedValue({ accountInfo: null }))
    expect(
      screen.getByText(mockShieldedZCashAccountInfo.orchardAddress!),
    ).toBeVisible()
  })

  it("doesn't renew the address of an account without shielding", async () => {
    const renewShieldedAddress = jest.fn()
    await renderDeposit(renewShieldedAddress, false)
    expect(renewShieldedAddress).not.toHaveBeenCalled()
    expect(screen.getByText(mockZecAccount.address)).toBeVisible()
    expect(screen.queryByText(S.BRAVE_WALLET_NEW_SHIELDED_ADDRESS)).toBeNull()
  })
})
