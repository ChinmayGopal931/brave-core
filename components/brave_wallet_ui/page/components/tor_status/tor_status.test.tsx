// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  useWalletTorStatus, //
} from '$wallet/common/hooks/use_wallet_tor_status'

// utils
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// components
import { TorStatus } from './tor_status'

jest.mock('$wallet/common/hooks/use_wallet_tor_status')

const { WalletTorStatus } = BraveWallet

const renderTorStatus = (torStatus?: BraveWallet.WalletTorStatus) => {
  jest.mocked(useWalletTorStatus).mockReturnValue(torStatus)
  return render(
    <TorStatus />,
    renderComponentOptionsWithMockStore(createMockStore({}, {})),
  )
}

describe('TorStatus', () => {
  it.each([undefined, WalletTorStatus.kUnavailable, WalletTorStatus.kOff])(
    'shows nothing with the status %s',
    (torStatus) => {
      const { container } = renderTorStatus(torStatus)
      expect(container).toBeEmptyDOMElement()
    },
  )

  it.each([
    [WalletTorStatus.kBlocked, S.BRAVE_WALLET_PANEL_BLOCKED],
    [WalletTorStatus.kConnecting, S.BRAVE_WALLET_PRIVACY_CONNECTING],
    [WalletTorStatus.kConnected, S.BRAVE_WALLET_PANEL_CONNECTED],
  ])('names the status %s', (torStatus, text) => {
    renderTorStatus(torStatus)
    expect(screen.getByRole('button')).toHaveTextContent(`Tor${text}`)
  })
})
