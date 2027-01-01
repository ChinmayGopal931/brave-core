// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  getWalletIpAddress,
  setWalletLockdownMode,
  setWalletUseTor,
  useWalletServerLogs,
} from '$wallet/common/hooks/use_wallet_privacy'
import {
  useWalletTorStatus, //
} from '$wallet/common/hooks/use_wallet_tor_status'

// utils
import { clickButton, getButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import {
  mockEthMainnet,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'

// components
import { Privacy } from './privacy'

jest.mock('$wallet/common/hooks/use_wallet_privacy')
jest.mock('$wallet/common/hooks/use_wallet_tor_status')
jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const { WalletTorStatus } = BraveWallet

const IP_ADDRESS = '192.0.2.1'

const renderPrivacy = async (
  torStatus?: BraveWallet.WalletTorStatus,
  serverLog?: Partial<BraveWallet.WalletServerLog>,
  isLockdownModeOn = false,
) => {
  jest
    .mocked(useWalletTorStatus)
    .mockReturnValue({ torStatus, isLockdownModeOn })
  jest.mocked(useWalletServerLogs).mockReturnValue(
    serverLog
      ? [
          {
            host: 'rpc.example.com',
            usedTor: true,
            requestCount: 1,
            lastRequestTime: { msec: 0 },
            accounts: [],
            ...serverLog,
          },
        ]
      : [],
  )
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      networks: [mockEthMainnet, mockSolanaMainnetNetwork],
    },
  )
  const makePage = () => (
    <MemoryRouter>
      <Privacy />
    </MemoryRouter>
  )
  const { container, rerender } = await act(async () =>
    render(makePage(), renderComponentOptionsWithMockStore(store)),
  )
  const changeTorStatus = (newStatus: BraveWallet.WalletTorStatus) =>
    act(async () => {
      jest
        .mocked(useWalletTorStatus)
        .mockReturnValue({ torStatus: newStatus, isLockdownModeOn })
      rerender(makePage())
    })
  return { changeTorStatus, container }
}

describe('Privacy', () => {
  it('claims nothing before the browser has answered', async () => {
    const { container } = await renderPrivacy()
    expect(container).toHaveTextContent(S.BRAVE_WALLET_PRIVACY_SERVERS_TITLE)
    expect(container).not.toHaveTextContent(/IP_ADDRESS|ACCOUNTS/)
  })

  it('says nothing about Tor if it is unavailable', async () => {
    const { container } = await renderPrivacy(WalletTorStatus.kUnavailable)
    expect(container).toHaveTextContent(mockAccount.name)
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_VISIBLE_TITLE,
    )
    expect(container).not.toHaveTextContent(/TOR/)
    expect(container.querySelector('leo-toggle')).toBeNull()
    expect(getWalletIpAddress).not.toHaveBeenCalled()
  })

  it('turns Tor on', async () => {
    const { container } = await renderPrivacy(WalletTorStatus.kOff)
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_VISIBLE_TITLE,
    )
    expect(
      screen.getAllByText(S.BRAVE_WALLET_PRIVACY_YOUR_IP_ADDRESS),
    ).toHaveLength(2)
    await clickButton(S.BRAVE_WALLET_PRIVACY_USE_TOR)
    expect(setWalletUseTor).toHaveBeenCalledWith(true)
  })

  it.each([WalletTorStatus.kOff, WalletTorStatus.kConnected])(
    'turns lockdown mode on with the Tor status %s',
    async (torStatus) => {
      await renderPrivacy(torStatus)
      await clickButton(S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE)
      expect(setWalletLockdownMode).toHaveBeenCalledWith(true)
    },
  )

  it("can't turn Tor off in lockdown mode", async () => {
    const { container } = await renderPrivacy(
      WalletTorStatus.kConnected,
      undefined,
      true,
    )
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE_DESCRIPTION,
    )
    expect(getButton(S.BRAVE_WALLET_PRIVACY_USE_TOR)).toBeDisabled()
    await clickButton(S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE)
    expect(setWalletLockdownMode).toHaveBeenCalledWith(false)
  })

  it.each([
    [true, false],
    [false, true],
  ])(
    'only ends lockdown mode while Tor is blocked: it is on: %s',
    async (isLockdownModeOn, isDisabled) => {
      const { container } = await renderPrivacy(
        WalletTorStatus.kBlocked,
        undefined,
        isLockdownModeOn,
      )
      expect(container).toHaveTextContent(
        S.BRAVE_WALLET_PRIVACY_TOR_BLOCKED_DESCRIPTION,
      )
      const button = getButton(S.BRAVE_WALLET_PRIVACY_LOCKDOWN_MODE)
      expect(button.disabled).toBe(isDisabled)
    },
  )

  it('shows the address of the user for all accounts without Tor', async () => {
    jest.mocked(getWalletIpAddress).mockResolvedValue(IP_ADDRESS)
    await renderPrivacy(WalletTorStatus.kOff)
    await clickButton(S.BRAVE_WALLET_PRIVACY_SHOW_IP_ADDRESS)
    expect(getWalletIpAddress).toHaveBeenCalledWith(null)
    expect(screen.getAllByText(IP_ADDRESS)).toHaveLength(3)
  })

  it('hides the address of the user if it arrives after Tor is on', async () => {
    let answer = (_: string) => {}
    jest.mocked(getWalletIpAddress).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const { changeTorStatus, container } = await renderPrivacy(
      WalletTorStatus.kOff,
    )
    await clickButton(S.BRAVE_WALLET_PRIVACY_SHOW_IP_ADDRESS)
    await changeTorStatus(WalletTorStatus.kConnecting)
    await act(async () => answer(IP_ADDRESS))
    expect(container).not.toHaveTextContent(IP_ADDRESS)
  })

  it('tells if the address of the user is not known', async () => {
    jest.mocked(getWalletIpAddress).mockResolvedValue(null)
    const { container } = await renderPrivacy(WalletTorStatus.kOff)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_PRIVACY_NO_ANSWER)
    await clickButton(S.BRAVE_WALLET_PRIVACY_SHOW_IP_ADDRESS)
    expect(container).toHaveTextContent(S.BRAVE_WALLET_PRIVACY_NO_ANSWER)
  })

  it.each([
    [
      WalletTorStatus.kBlocked,
      S.BRAVE_WALLET_PRIVACY_TOR_BLOCKED_TITLE,
      S.BRAVE_WALLET_PRIVACY_NO_ANSWER,
    ],
    [
      WalletTorStatus.kConnecting,
      S.BRAVE_WALLET_PRIVACY_TOR_CONNECTING_TITLE,
      S.BRAVE_WALLET_PRIVACY_CONNECTING,
    ],
  ])(
    'asks for no address with the Tor status %s',
    async (torStatus, title, accountText) => {
      const { container } = await renderPrivacy(torStatus)
      expect(container).toHaveTextContent(title)
      expect(container).not.toHaveTextContent(
        S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_HIDDEN_TITLE,
      )
      expect(screen.getAllByText(accountText)).toHaveLength(2)
      expect(container.querySelector('leo-toggle')).not.toBeNull()
      expect(container).not.toHaveTextContent(
        S.BRAVE_WALLET_PRIVACY_SHOW_IP_ADDRESS,
      )
      expect(getWalletIpAddress).not.toHaveBeenCalled()
    },
  )

  it('shows the address of each account with Tor', async () => {
    jest
      .mocked(getWalletIpAddress)
      .mockImplementation(async (accountKey) =>
        accountKey === mockAccount.accountId.uniqueKey ? IP_ADDRESS : null,
      )
    const { container } = await renderPrivacy(WalletTorStatus.kConnected)
    await waitFor(() => expect(container).toHaveTextContent(IP_ADDRESS))
    expect(screen.getAllByText(S.BRAVE_WALLET_PRIVACY_NO_ANSWER)).toHaveLength(
      1,
    )
    expect(getWalletIpAddress).toHaveBeenCalledTimes(2)
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_HIDDEN_TITLE,
    )
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVACY_ACCOUNTS_TOR_DESCRIPTION,
    )
  })

  it('forgets the addresses of all accounts if Tor is blocked', async () => {
    let answerLate = () => {}
    jest.mocked(getWalletIpAddress).mockImplementation((accountKey) =>
      accountKey === mockAccount.accountId.uniqueKey
        ? Promise.resolve(IP_ADDRESS)
        : new Promise((resolve) => {
            answerLate = () => resolve(IP_ADDRESS)
          }),
    )
    const { changeTorStatus, container } = await renderPrivacy(
      WalletTorStatus.kConnected,
    )
    expect(container).toHaveTextContent(IP_ADDRESS)
    await changeTorStatus(WalletTorStatus.kBlocked)
    await act(async () => answerLate())
    expect(container).not.toHaveTextContent(IP_ADDRESS)
  })

  it.each([
    [[], S.BRAVE_WALLET_PRIVACY_KNOWS_NO_ACCOUNT],
    [
      [mockAccount.accountId.uniqueKey],
      `${S.BRAVE_WALLET_PRIVACY_KNOWS_SOME_ACCOUNTS} 1 2`,
    ],
    [
      [mockAccount.accountId.uniqueKey, mockSolanaAccount.accountId.uniqueKey],
      S.BRAVE_WALLET_PRIVACY_KNOWS_ALL_ACCOUNTS,
    ],
  ])('tells which accounts a company knows: %j', async (accounts, text) => {
    const { container } = await renderPrivacy(WalletTorStatus.kConnected, {
      accounts,
    })
    expect(container).toHaveTextContent(text)
  })

  it("doesn't forget that a company knows a removed account", async () => {
    const { container } = await renderPrivacy(WalletTorStatus.kConnected, {
      accounts: ['removed account'],
    })
    expect(container).toHaveTextContent('rpc.example.com')
    expect(container).not.toHaveTextContent(/PRIVACY_KNOWS/)
  })

  it.each([
    [true, S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_HIDDEN],
    [false, S.BRAVE_WALLET_PRIVACY_IP_ADDRESS_SEEN],
  ])(
    'tells if a company saw the address of the user: Tor %s',
    async (usedTor, text) => {
      await renderPrivacy(WalletTorStatus.kConnected, { usedTor })
      expect(screen.getByText(text)).toBeInTheDocument()
    },
  )

  it.each([
    ['mainnet.infura.io', 'Ethereum Mainnet'],
    ['gate3.wallet.brave.com', S.BRAVE_WALLET_PRIVACY_SERVER_PRICES_AND_SWAPS],
    ['rpc.example.com', ''],
  ])('tells what the server %s is for', async (host, purpose) => {
    const { container } = await renderPrivacy(WalletTorStatus.kConnected, {
      host,
      requestCount: 3,
    })
    await act(async () =>
      screen.getByRole('button', { expanded: false }).click(),
    )
    expect(container).toHaveTextContent(
      `${purpose}${host}${S.BRAVE_WALLET_PRIVACY_REQUEST_COUNT} 3`,
    )
  })
})
