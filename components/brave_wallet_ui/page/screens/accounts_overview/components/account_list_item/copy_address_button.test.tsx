// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import { getAPIProxy } from '../../../../../common/async/bridge'
import { copyToClipboard } from '$wallet/utils/copy-to-clipboard'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockBitcoinAccount,
  mockZecAccount,
} from '$wallet/common/constants/mocks'

// components
import { CopyAddressButton } from './copy_address_button'

jest.mock('$wallet/utils/copy-to-clipboard')

const clickCopy = async (
  account: BraveWallet.AccountInfo,
  shieldedAddress?: string | null,
) => {
  const store = createMockStore({})
  const { braveWalletService, zcashWalletService } = getAPIProxy()
  braveWalletService.generateReceiveAddress = jest
    .fn()
    .mockResolvedValue({ address: 'bc1-receive', errorMessage: null })
  zcashWalletService.renewShieldedAddress = jest.fn().mockResolvedValue({
    accountInfo: shieldedAddress && { orchardAddress: shieldedAddress },
  })
  render(
    <CopyAddressButton
      account={account}
      isShieldedAccount={shieldedAddress !== undefined}
    />,
    renderComponentOptionsWithMockStore(store),
  )
  await act(async () => screen.getByRole('button').click())
}

describe('CopyAddressButton', () => {
  beforeEach(() => {
    jest.mocked(copyToClipboard).mockReset().mockResolvedValue(true)
  })

  // jsdom does not provide the native methods used by the Nala dialog.
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
  })

  it('copies the address of an account', async () => {
    await clickCopy(mockAccount)
    expect(copyToClipboard).toHaveBeenCalledWith(mockAccount.address)
    expect(
      screen.getByRole('button').querySelector('[name="check-normal"]'),
    ).not.toBeNull()
  })

  it('gets the address of an account that has several', async () => {
    await clickCopy({ ...mockBitcoinAccount, address: '' })
    expect(copyToClipboard).toHaveBeenCalledWith('bc1-receive')
  })

  it('copies a new address of a shielded account', async () => {
    await clickCopy(mockZecAccount, 'u1-new')
    expect(copyToClipboard).toHaveBeenCalledWith('u1-new')
  })

  it('copies nothing without a new address', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    await clickCopy(mockZecAccount, null)
    expect(copyToClipboard).not.toHaveBeenCalled()
    expect(
      screen.getByText(S.BRAVE_WALLET_RECEIVE_ADDRESS_UNAVAILABLE),
    ).toBeInTheDocument()
  })

  it('offers the exact address for manual copy when the clipboard rejects it', async () => {
    const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const writeText = jest
      .fn()
      .mockRejectedValue(new Error('Clipboard unavailable'))
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    const realCopy = jest.requireActual('$wallet/utils/copy-to-clipboard')
    jest
      .mocked(copyToClipboard)
      .mockImplementationOnce(realCopy.copyToClipboard)
    try {
      await clickCopy(mockZecAccount, 'u1-generated')
      expect(writeText).toHaveBeenCalledWith('u1-generated')
      expect(
        screen.getByRole('button').querySelector('[name="check-normal"]'),
      ).toBeNull()
      expect(
        screen.getByText(S.BRAVE_WALLET_COPY_ADDRESS_FAILED),
      ).toBeInTheDocument()
      expect(screen.getByText('u1-generated')).toBeInTheDocument()
    } finally {
      if (previous) {
        Object.defineProperty(navigator, 'clipboard', previous)
      } else {
        Reflect.deleteProperty(navigator, 'clipboard')
      }
    }
  })

  it.each(['switching accounts', 'copying another row'])(
    'ignores a delayed result after %s',
    async (action) => {
      const store = createMockStore({})
      let resolveAddress!: (result: {
        accountInfo: { orchardAddress: string }
      }) => void
      const address = new Promise<{ accountInfo: { orchardAddress: string } }>(
        (resolve) => {
          resolveAddress = resolve
        },
      )
      const renew = jest.fn().mockReturnValue(address)
      getAPIProxy().zcashWalletService.renewShieldedAddress = renew
      const second = (
        <CopyAddressButton
          account={mockAccount}
          isShieldedAccount={false}
        />
      )
      const { rerender } = render(
        <>
          <CopyAddressButton
            account={mockZecAccount}
            isShieldedAccount
          />
          {second}
        </>,
        renderComponentOptionsWithMockStore(store),
      )
      const [firstButton, secondButton] = screen.getAllByRole('button')
      await act(async () => firstButton.click())
      expect(renew).toHaveBeenCalledWith(mockZecAccount.accountId)
      if (action === 'switching accounts') {
        rerender(<>{second}</>)
      } else {
        await act(async () => secondButton.click())
      }
      await act(async () =>
        resolveAddress({ accountInfo: { orchardAddress: 'u1-stale' } }),
      )
      const expectedCopies =
        action === 'switching accounts' ? [] : [[mockAccount.address]]
      expect(jest.mocked(copyToClipboard).mock.calls).toEqual(expectedCopies)
    },
  )
})
