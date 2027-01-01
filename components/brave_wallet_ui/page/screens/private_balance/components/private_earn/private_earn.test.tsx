// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { createMemoryHistory } from 'history'
import { Router } from 'react-router'
import { act, render } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import { LOCAL_STORAGE_KEYS } from '$wallet/common/constants/local-storage-keys'

// hooks
import { useEarnBalances } from '$wallet/common/hooks/use_earn'
import {
  getWalletShieldHandler, //
} from '$wallet/common/hooks/use_shielded_balance'
import { useWalletTorStatus } from '$wallet/common/hooks/use_wallet_tor_status'

// utils
import { getAPIProxy } from '../../../../../common/async/bridge'
import { clickButton, typeText } from '$wallet/utils/nala_test_utils'
import { makeEarnRoute } from '$wallet/utils/routes-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockBitcoinAccount,
  mockEthAccount,
} from '$wallet/common/constants/mocks'
import {
  mockShieldedBalance, //
} from '$wallet/stories/mock-data/mock-shielded-balance'

// components
import { PrivateEarn } from './private_earn'

jest.mock('$wallet/common/hooks/use_earn')
jest.mock('$wallet/common/hooks/use_shielded_balance')
jest.mock('$wallet/common/hooks/use_wallet_tor_status')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const { WalletTorStatus } = BraveWallet

const renderTab = async ({
  hasAccount = true,
  hasBalance = true,
  available = '0',
  torStatus = WalletTorStatus.kConnected,
} = {}) => {
  localStorage.clear()
  if (hasAccount) {
    localStorage.setItem(
      LOCAL_STORAGE_KEYS.PRIVATE_EARN_ADDRESS,
      mockEthAccount.address,
    )
  }
  jest
    .mocked(useWalletTorStatus)
    .mockReturnValue({ torStatus, isLockdownModeOn: false })
  jest.mocked(useEarnBalances).mockReturnValue({
    balances: (hasBalance ? [mockAccount, mockEthAccount] : [mockAccount]).map(
      ({ accountId }) => ({
        optionId: 'usdc',
        accountId,
        // Only the first account is public.
        available: accountId === mockAccount.accountId ? '7000000' : available,
        deposited: '0',
        shares: '0',
        stakes: [],
      }),
    ),
    isIncomplete: !hasBalance,
    isLoading: false,
    refetch: jest.fn(),
  })
  const preparePayment = jest
    .fn()
    .mockResolvedValue({ payment: { receives: '24500000', fee: '500000' } })
  jest.mocked(getWalletShieldHandler).mockReturnValue({
    preparePayment,
  } as unknown as BraveWallet.WalletShieldHandlerRemote)
  const store = createMockStore(
    {},
    { accountInfos: [mockBitcoinAccount, mockAccount, mockEthAccount] },
  )
  const { keyringService } = getAPIProxy()
  const addAccount = jest
    .fn()
    .mockResolvedValue({ accountInfo: mockEthAccount })
  keyringService.addAccount = addAccount
  keyringService.getChecksumEthAddress = async (address) => ({
    checksumAddress: address,
  })
  const history = createMemoryHistory()
  const { container } = await act(async () =>
    render(
      <Router history={history}>
        <PrivateEarn
          balance={mockShieldedBalance}
          onSent={jest.fn()}
        />
      </Router>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return { addAccount, container, history, preparePayment }
}

describe('PrivateEarn', () => {
  it('creates the account first', async () => {
    const { addAccount, container } = await renderTab({ hasAccount: false })
    expect(container.querySelector('leo-input')).toBeNull()
    await clickButton(S.BRAVE_WALLET_PRIVATE_EARN_CREATE_ACCOUNT)
    expect(addAccount).toHaveBeenCalledWith(
      BraveWallet.CoinType.ETH,
      BraveWallet.KeyringId.kDefault,
      S.BRAVE_WALLET_PRIVATE_EARN_ACCOUNT_NAME,
    )
    expect(localStorage.getItem(LOCAL_STORAGE_KEYS.PRIVATE_EARN_ADDRESS)).toBe(
      mockEthAccount.address,
    )
  })

  it('pays only the new account, without a warning about it', async () => {
    const { container, preparePayment } = await renderTab()
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_EARN_READY}0 USDC`,
    )
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '25')
    await clickButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)
    expect(preparePayment).toHaveBeenCalledWith(
      mockEthAccount.address,
      '25000000',
    )
    expect(container.querySelector('leo-alert')).toBeNull()
  })

  it('never presents a missing private balance as zero or the public balance', async () => {
    const { container } = await renderTab({ hasBalance: false })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_EARN_BALANCES_INCOMPLETE)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_PRIVATE_EARN_READY)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_PRIVATE_EARN_EARNING)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_PRIVATE_EARN_OPEN)
  })

  it('opens the Earn page with the new account', async () => {
    const { history } = await renderTab({ available: '24500000' })
    await clickButton(S.BRAVE_WALLET_PRIVATE_EARN_OPEN)
    expect(history.location.pathname + history.location.search).toBe(
      makeEarnRoute('usdc', mockEthAccount.accountId.uniqueKey),
    )
  })

  it('warns if servers see the IP address', async () => {
    const { container } = await renderTab({
      torStatus: WalletTorStatus.kOff,
    })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_EARN_NO_TOR_WARNING,
    )
  })
})
