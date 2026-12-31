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
import { clickButton, getButton, typeText } from '$wallet/utils/nala_test_utils'
import { copyToClipboard } from '$wallet/utils/copy-to-clipboard'
import { generateQRCode } from '$wallet/utils/qr-code-utils'
import * as features from '$wallet/utils/feature_utils'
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
import {
  mockUSDCoin,
  mockZecToken,
} from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockEthMainnet,
  mockSepolia,
} from '$wallet/stories/mock-data/mock-networks'
import {
  mockShieldedZCashAccountInfo, //
} from '$wallet/stories/mock-data/mock-zcash-account-info'

// components
import { Deposit } from './deposit'

jest.mock('$wallet/utils/copy-to-clipboard')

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

describe('Ethereum stealth receive', () => {
  const id = 'st:eth:0x' + 'af'.repeat(1250)
  const scan = {
    fromBlock: 22995001,
    toBlock: 23000000,
    addresses: ['0xdA68152aAdd0546949E9d0B5F35b18dc1f4f8b27'],
  }

  const renderEthereum = async (enabled = true, network = mockEthMainnet) => {
    const asset = { ...mockUSDCoin, chainId: network.chainId }
    jest.spyOn(features, 'isStealthReceiveEnabled').mockReturnValue(enabled)
    const store = createMockStore(
      {},
      {
        accountInfos: [mockAccount],
        networks: [network],
        userAssets: [asset],
      },
    )
    const getStealthMetaAddress = jest
      .fn()
      .mockResolvedValue({ metaAddress: id })
    const scanStealthPayments = jest.fn().mockResolvedValue({ scan })
    Object.assign(getAPIProxy().keyringService, {
      getStealthMetaAddress,
      scanStealthPayments,
    })
    await act(async () =>
      render(
        <MemoryRouter
          initialEntries={[makeDepositAccountRoute(getAssetIdKey(asset))]}
        >
          <Deposit />
        </MemoryRouter>,
        renderComponentOptionsWithMockStore(store),
      ),
    )
    return { getStealthMetaAddress, scanStealthPayments }
  }

  const openStealth = () =>
    act(async () => screen.getByText(S.BRAVE_WALLET_STEALTH_ID).click())

  afterEach(() => jest.restoreAllMocks())

  it('keeps normal Receive local until the user selects a stealth ID', async () => {
    const { getStealthMetaAddress, scanStealthPayments } =
      await renderEthereum()
    expect(screen.getByText(mockAccount.address)).toBeVisible()
    expect(getStealthMetaAddress).not.toHaveBeenCalled()
    expect(scanStealthPayments).not.toHaveBeenCalled()
    await openStealth()
    expect(screen.queryByText(mockAccount.address)).toBeNull()
    expect(scanStealthPayments).toHaveBeenCalledTimes(1)
    expect(scanStealthPayments).toHaveBeenCalledWith(0)
    expect(screen.getByTitle(scan.addresses[0])).toBeVisible()
    await clickButton(S.BRAVE_WALLET_STEALTH_RECOVER)
    expect(scanStealthPayments).toHaveBeenLastCalledWith(scan.fromBlock - 1)
    await clickButton(S.BRAVE_WALLET_STEALTH_COPY)
    expect(copyToClipboard).toHaveBeenCalledWith(id)
    expect(
      await screen.findByAltText(S.BRAVE_WALLET_STEALTH_QR),
    ).toHaveAttribute('src', await generateQRCode(id))
    await act(async () => screen.getByText(S.BRAVE_WALLET_ADDRESS).click())
    expect(screen.getByText(mockAccount.address)).toBeVisible()
    expect(screen.queryByAltText(S.BRAVE_WALLET_STEALTH_QR)).toBeNull()
  })

  it('does not show a public address as a fallback for a missing ID', async () => {
    const { getStealthMetaAddress, scanStealthPayments } =
      await renderEthereum()
    getStealthMetaAddress.mockResolvedValueOnce({ metaAddress: null })
    await openStealth()
    expect(screen.getByText(S.BRAVE_WALLET_STEALTH_UNAVAILABLE)).toBeVisible()
    expect(screen.queryByText(mockAccount.address)).toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
    expect(scanStealthPayments).not.toHaveBeenCalled()
    await clickButton(S.BRAVE_WALLET_BUTTON_RETRY)
    expect(screen.getByTitle(scan.addresses[0])).toBeVisible()
  })

  it('checks a previous announcement block and distinguishes scan errors from no matches', async () => {
    const { scanStealthPayments } = await renderEthereum()
    scanStealthPayments.mockResolvedValueOnce({ scan: null })
    await openStealth()
    expect(screen.getByText(S.BRAVE_WALLET_STEALTH_SCAN_ERROR)).toBeVisible()
    expect(screen.queryByText(S.BRAVE_WALLET_STEALTH_EMPTY)).toBeNull()
    await typeText(S.BRAVE_WALLET_STEALTH_BLOCK, '4294967296')
    expect(getButton(S.BRAVE_WALLET_STEALTH_RECOVER)).toBeDisabled()
    await typeText(S.BRAVE_WALLET_STEALTH_BLOCK, '22000000')
    scanStealthPayments.mockResolvedValueOnce({
      scan: { ...scan, addresses: [] },
    })
    await clickButton(S.BRAVE_WALLET_STEALTH_RECOVER)
    expect(scanStealthPayments).toHaveBeenLastCalledWith(22000000)
    expect(screen.getByText(S.BRAVE_WALLET_STEALTH_EMPTY)).toBeVisible()
  })

  it('never offers the mainnet ID for a different Ethereum network', async () => {
    const { getStealthMetaAddress, scanStealthPayments } = await renderEthereum(
      true,
      mockSepolia,
    )
    expect(screen.getByText(mockAccount.address)).toBeVisible()
    expect(screen.queryByText(S.BRAVE_WALLET_STEALTH_ID)).toBeNull()
    expect(getStealthMetaAddress).not.toHaveBeenCalled()
    expect(scanStealthPayments).not.toHaveBeenCalled()
  })

  it('keeps the tab hidden when the native receiver is off', async () => {
    const { getStealthMetaAddress } = await renderEthereum(false)
    expect(screen.queryByText(S.BRAVE_WALLET_STEALTH_ID)).toBeNull()
    expect(getStealthMetaAddress).not.toHaveBeenCalled()
  })
})
