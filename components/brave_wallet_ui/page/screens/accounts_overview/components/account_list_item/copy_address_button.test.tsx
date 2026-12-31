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
  beforeEach(() => jest.mocked(copyToClipboard).mockClear())

  it('copies the address of an account', async () => {
    await clickCopy(mockAccount)
    expect(copyToClipboard).toHaveBeenCalledWith(mockAccount.address)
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
  })
})
