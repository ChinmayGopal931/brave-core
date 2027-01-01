// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// types
import { BraveWallet, WalletRoutes } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import { getAssetIdKey } from '$wallet/utils/asset-utils'
import {
  makeDepositAccountRoute,
  makeDepositRoute,
} from '$wallet/utils/routes-utils'
import { clickButton, getButton, typeText } from '$wallet/utils/nala_test_utils'
import { copyToClipboard } from '$wallet/utils/copy-to-clipboard'
import { generateQRCode } from '$wallet/utils/qr-code-utils'
import * as features from '$wallet/utils/feature_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// options
import { makeNetworkAsset } from '$wallet/options/asset-options'

// mocks
import {
  mockAccount,
  mockSolanaAccount,
  mockSolanaMainnetNetwork,
  mockZecAccount,
  mockZecMainnetNetwork,
} from '$wallet/common/constants/mocks'
import {
  mockUSDCoin,
  mockZecToken,
} from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockBNBChainNetwork,
  mockEthMainnet,
  mockSepolia,
} from '$wallet/stories/mock-data/mock-networks'
import {
  mockShieldedZCashAccountInfo, //
} from '$wallet/stories/mock-data/mock-zcash-account-info'

// components
import { Deposit } from './deposit'

jest.mock('$wallet/utils/copy-to-clipboard')

// Without a layout, the list has no height and shows nothing.
jest.mock('react-virtualized-auto-sizer', () => ({
  __esModule: true,
  default: ({
    children,
  }: {
    children: (size: { width: number; height: number }) => React.ReactNode
  }) => children({ width: 500, height: 1000 }),
}))

const renderDeposit = async (
  renewShieldedAddress: jest.Mock,
  isShielded = true,
  transparentLookup?: Promise<{
    address: string | null
    errorMessage: string | null
  }>,
  beforeRender?: () => void,
) => {
  // Index-based accounts have no fixed address in the native keyring.
  const account = transparentLookup
    ? {
        ...mockZecAccount,
        address: '',
        accountId: { ...mockZecAccount.accountId, address: '' },
      }
    : mockZecAccount
  const store = createMockStore(
    { walletStateOverride: { isZCashShieldedTransactionsEnabled: true } },
    {
      accountInfos: [mockAccount, mockSolanaAccount, account],
      networks: [mockZecMainnetNetwork],
      userAssets: [mockZecToken],
    },
  )
  if (transparentLookup) {
    getAPIProxy().braveWalletService.generateReceiveAddress = jest
      .fn()
      .mockReturnValue(transparentLookup)
  }
  Object.assign(getAPIProxy().zcashWalletService, {
    getZCashAccountInfo: async () => ({
      accountInfo: {
        ...mockShieldedZCashAccountInfo,
        ...(!isShielded && { accountShieldBirthday: undefined }),
      },
    }),
    renewShieldedAddress,
  })
  beforeRender?.()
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

const copyDisplayedAddress = () =>
  act(async () => screen.getByLabelText(S.BRAVE_WALLET_COPY_ADDRESS).click())

describe('Deposit', () => {
  beforeEach(() => {
    jest.mocked(copyToClipboard).mockReset().mockResolvedValue(true)
  })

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

  it('shows a shielded address while transparent address discovery is pending', async () => {
    const renewAddress = jest.fn().mockResolvedValue(makeAnswer('u1-new'))
    await renderDeposit(renewAddress, true, new Promise(() => {}))
    expect(renewAddress).toHaveBeenCalledTimes(1)
    const discover = getAPIProxy().braveWalletService.generateReceiveAddress
    expect(discover).not.toHaveBeenCalled()
    expect(screen.getByText('u1-new')).toBeVisible()

    await act(async () => screen.getByText(S.BRAVE_WALLET_TRANSPARENT).click())
    expect(discover).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('u1-new')).toBeNull()
    expect(screen.queryByLabelText(S.BRAVE_WALLET_COPY_ADDRESS)).toBeNull()
    expect(screen.queryByAltText('u1-new')).toBeNull()

    await act(async () => screen.getByText(S.BRAVE_WALLET_SHIELDED).click())
    expect(screen.getByText('u1-new')).toBeVisible()
    await copyDisplayedAddress()
    expect(copyToClipboard).toHaveBeenCalledWith('u1-new')
  })

  it('uses the selected receiver for text, QR and copy', async () => {
    await renderDeposit(
      jest.fn().mockResolvedValue(makeAnswer('u1-new', 'u1-unified-new')),
      true,
      Promise.resolve({ address: 't1-transparent', errorMessage: null }),
    )
    for (const [option, address] of [
      [S.BRAVE_WALLET_SHIELDED, 'u1-new'],
      [S.BRAVE_WALLET_UNIFIED, 'u1-unified-new'],
      [S.BRAVE_WALLET_TRANSPARENT, 't1-transparent'],
    ]) {
      await act(async () => screen.getByText(option).click())
      expect(screen.getByText(address)).toBeVisible()
      expect(await screen.findByAltText(address)).toHaveAttribute(
        'src',
        await generateQRCode(address),
      )
      expect(screen.queryByText(S.BRAVE_WALLET_COPIED_TO_CLIPBOARD)).toBeNull()
      await copyDisplayedAddress()
      expect(copyToClipboard).toHaveBeenLastCalledWith(address)
      expect(screen.getByText(S.BRAVE_WALLET_COPIED_TO_CLIPBOARD)).toBeVisible()
    }
  })

  it('never starts transparent discovery if account details fail', async () => {
    const getInfo = jest
      .fn()
      .mockResolvedValueOnce({ accountInfo: null })
      .mockResolvedValue({ accountInfo: mockShieldedZCashAccountInfo })
    const renewAddress = jest.fn().mockResolvedValue(makeAnswer('u1-new'))
    await renderDeposit(
      renewAddress,
      true,
      Promise.resolve({
        address: 't1-transparent',
        errorMessage: null,
      }),
      () => {
        getAPIProxy().zcashWalletService.getZCashAccountInfo = getInfo
      },
    )
    expect(
      screen.getByText(S.BRAVE_WALLET_RECEIVE_ADDRESS_UNAVAILABLE),
    ).toBeVisible()
    expect(screen.queryByLabelText(S.BRAVE_WALLET_COPY_ADDRESS)).toBeNull()
    expect(renewAddress).not.toHaveBeenCalled()
    await clickButton(S.BRAVE_WALLET_BUTTON_RETRY)
    expect(screen.getByText('u1-new')).toBeVisible()
    expect(
      getAPIProxy().braveWalletService.generateReceiveAddress,
    ).not.toHaveBeenCalled()
  })

  it('recovers from failed transparent discovery without replacing the shielded address', async () => {
    await renderDeposit(
      jest.fn().mockResolvedValue(makeAnswer('u1-new')),
      true,
      Promise.resolve({ address: null, errorMessage: 'offline' }),
    )
    await act(async () => screen.getByText(S.BRAVE_WALLET_TRANSPARENT).click())
    expect(
      screen.getByText(S.BRAVE_WALLET_RECEIVE_ADDRESS_UNAVAILABLE),
    ).toBeVisible()
    expect(screen.queryByLabelText(S.BRAVE_WALLET_COPY_ADDRESS)).toBeNull()
    getAPIProxy().braveWalletService.generateReceiveAddress = jest
      .fn()
      .mockResolvedValue({
        address: 't1-recovered',
        errorMessage: null,
      })
    await clickButton(S.BRAVE_WALLET_BUTTON_RETRY)
    expect(screen.getByText('t1-recovered')).toBeVisible()
    await act(async () => screen.getByText(S.BRAVE_WALLET_SHIELDED).click())
    expect(screen.getByText('u1-new')).toBeVisible()
    expect(
      screen.queryByText(S.BRAVE_WALLET_RECEIVE_ADDRESS_UNAVAILABLE),
    ).toBeNull()
  })

  it('leaves the address available for manual copy after a denied write', async () => {
    jest.mocked(copyToClipboard).mockResolvedValueOnce(false)
    await renderDeposit(jest.fn().mockResolvedValue(makeAnswer('u1-new')))
    await copyDisplayedAddress()
    expect(screen.getByText('u1-new')).toBeVisible()
    expect(screen.getByText(S.BRAVE_WALLET_COPY_ADDRESS_FAILED)).toBeVisible()
    expect(screen.queryByText(S.BRAVE_WALLET_COPIED_TO_CLIPBOARD)).toBeNull()
    await copyDisplayedAddress()
    expect(screen.queryByText(S.BRAVE_WALLET_COPY_ADDRESS_FAILED)).toBeNull()
    expect(screen.getByText(S.BRAVE_WALLET_COPIED_TO_CLIPBOARD)).toBeVisible()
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

  it('does not describe a previous address as fresh after a renewal error', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const renewAddress = jest.fn().mockResolvedValue({ accountInfo: null })
    await renderDeposit(
      renewAddress,
      true,
      Promise.resolve({
        address: 't1-transparent',
        errorMessage: null,
      }),
    )
    expect(renewAddress).toHaveBeenCalledTimes(1)
    expect(
      screen.queryByText(S.BRAVE_WALLET_NEW_SHIELDED_ADDRESS_DESCRIPTION),
    ).toBeNull()
    expect(
      screen.getByText(S.BRAVE_WALLET_PREVIOUS_SHIELDED_ADDRESS),
    ).toBeVisible()
    await act(async () => screen.getByText(S.BRAVE_WALLET_UNIFIED).click())
    expect(
      screen.getByText(S.BRAVE_WALLET_PREVIOUS_SHIELDED_ADDRESS),
    ).toBeVisible()
    expect(
      screen.getByText(mockShieldedZCashAccountInfo.unifiedAddress!),
    ).toBeVisible()
    renewAddress.mockResolvedValueOnce(
      makeAnswer('u1-new', 'u1-renewed-unified'),
    )
    await clickButton(S.BRAVE_WALLET_BUTTON_RETRY)
    expect(
      screen.queryByText(S.BRAVE_WALLET_PREVIOUS_SHIELDED_ADDRESS),
    ).toBeNull()
    expect(screen.getByText('u1-renewed-unified')).toBeVisible()
  })

  it("doesn't renew the address of an account without shielding", async () => {
    const renewShieldedAddress = jest.fn()
    await renderDeposit(renewShieldedAddress, false)
    expect(renewShieldedAddress).not.toHaveBeenCalled()
    expect(screen.getByText(mockZecAccount.address)).toBeVisible()
    expect(screen.queryByText(S.BRAVE_WALLET_NEW_SHIELDED_ADDRESS)).toBeNull()
  })
})

describe('Deposit asset list', () => {
  const mockBaseNetwork = {
    ...mockEthMainnet,
    chainId: BraveWallet.BASE_MAINNET_CHAIN_ID,
    chainName: 'Base',
  }

  const renderAt = async (route: string) => {
    const store = createMockStore(
      {},
      {
        accountInfos: [mockAccount, mockSolanaAccount],
        networks: [
          mockBaseNetwork,
          mockEthMainnet,
          mockBNBChainNetwork,
          mockSolanaMainnetNetwork,
          mockSepolia,
        ],
        userAssets: [],
        blockchainTokens: [],
      },
    )
    return act(async () =>
      render(
        <MemoryRouter initialEntries={[route]}>
          <Deposit />
        </MemoryRouter>,
        renderComponentOptionsWithMockStore(store),
      ),
    )
  }

  it('lists a token once for all EVM networks', async () => {
    await renderAt(WalletRoutes.DepositPageStart)
    expect(
      screen.getAllByText(S.BRAVE_WALLET_TOKEN_ON_SEVERAL_NETWORKS),
    ).toHaveLength(1)
    // BNB, SOL and the ETH on Sepolia
    expect(
      screen.getAllByText(S.BRAVE_WALLET_PORTFOLIO_ASSET_NETWORK_DESCRIPTION),
    ).toHaveLength(3)

    await act(async () =>
      screen.getByText(S.BRAVE_WALLET_TOKEN_ON_SEVERAL_NETWORKS).click(),
    )
    await clickButton(S.BRAVE_WALLET_BUTTON_CONTINUE)
    expect(screen.getByText(mockAccount.address)).toBeVisible()
    expect(
      screen.getByText(S.BRAVE_WALLET_DEPOSIT_SAME_EVM_ADDRESS),
    ).toBeVisible()
  })

  it('lists the token of the network that the user filters for', async () => {
    await renderAt(
      makeDepositRoute('', {
        chainId: mockBaseNetwork.chainId,
        coinType: mockBaseNetwork.coin.toString(),
      }),
    )
    expect(
      screen.queryByText(S.BRAVE_WALLET_TOKEN_ON_SEVERAL_NETWORKS),
    ).toBeNull()
    expect(
      screen.getAllByText(S.BRAVE_WALLET_PORTFOLIO_ASSET_NETWORK_DESCRIPTION),
    ).toHaveLength(1)
  })

  it('names the only network of a token that is not on EVM networks', async () => {
    await renderAt(
      makeDepositAccountRoute(
        getAssetIdKey(makeNetworkAsset(mockSolanaMainnetNetwork)),
      ),
    )
    expect(
      screen.getByText(S.BRAVE_WALLET_DEPOSIT_ONLY_SEND_ON_X_NETWORK),
    ).toBeVisible()
    expect(
      screen.queryByText(S.BRAVE_WALLET_DEPOSIT_SAME_EVM_ADDRESS),
    ).toBeNull()
  })
})

describe('Ethereum stealth receive', () => {
  const id = 'st:eth:0x' + 'af'.repeat(1250)
  const chainId = mockEthMainnet.chainId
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
    // Unlike an address, the ID is for one network.
    expect(
      screen.getByText(S.BRAVE_WALLET_DEPOSIT_ONLY_SEND_ON_X_NETWORK),
    ).toBeVisible()
    expect(getStealthMetaAddress).toHaveBeenCalledWith(chainId)
    expect(scanStealthPayments).toHaveBeenCalledTimes(1)
    expect(scanStealthPayments).toHaveBeenCalledWith(chainId, 0)
    expect(screen.getByTitle(scan.addresses[0])).toBeVisible()
    await clickButton(S.BRAVE_WALLET_STEALTH_RECOVER)
    expect(scanStealthPayments).toHaveBeenLastCalledWith(
      chainId,
      scan.fromBlock - 1,
    )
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
    expect(scanStealthPayments).toHaveBeenLastCalledWith(chainId, 22000000)
    expect(screen.getByText(S.BRAVE_WALLET_STEALTH_EMPTY)).toBeVisible()
  })

  it('uses the ID and the first block of the selected network', async () => {
    const { getStealthMetaAddress, scanStealthPayments } = await renderEthereum(
      true,
      mockSepolia,
    )
    await openStealth()
    expect(getStealthMetaAddress).toHaveBeenCalledWith(mockSepolia.chainId)
    expect(scanStealthPayments).toHaveBeenCalledWith(mockSepolia.chainId, 0)
    await typeText(S.BRAVE_WALLET_STEALTH_BLOCK, '5486596')
    expect(getButton(S.BRAVE_WALLET_STEALTH_RECOVER)).toBeDisabled()
    await typeText(S.BRAVE_WALLET_STEALTH_BLOCK, '5486597')
    await clickButton(S.BRAVE_WALLET_STEALTH_RECOVER)
    expect(scanStealthPayments).toHaveBeenLastCalledWith(
      mockSepolia.chainId,
      5486597,
    )
  })

  it('never offers an ID on a network without stealth payments', async () => {
    const { getStealthMetaAddress, scanStealthPayments } = await renderEthereum(
      true,
      mockBNBChainNetwork,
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
