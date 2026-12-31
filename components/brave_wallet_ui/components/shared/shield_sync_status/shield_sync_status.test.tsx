// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render, screen } from '@testing-library/react'

// Types
import { AccountPageTabs } from '$wallet/constants/types'

// Utils
import { getAPIProxy } from '../../../common/async/bridge'
import { makeAccountRoute } from '$wallet/utils/routes-utils'
import { clickButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockZecAccount } from '$wallet/common/constants/mocks'

// Components
import { ShieldSyncStatus } from './shield_sync_status'

const mockUseAccountSyncStatus = jest.fn()

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

jest.mock('$wallet/common/hooks/use_is_account_syncing', () => ({
  useAccountSyncStatus: () => mockUseAccountSyncStatus(),
}))

const latestScannedBlock = 1000

const renderStatus = (
  props: Partial<React.ComponentProps<typeof ShieldSyncStatus>>,
  sync = {},
  isPanel = false,
) => {
  const store = createMockStore({ uiStateOverride: { isPanel } })
  const { zcashWalletService } = getAPIProxy()
  zcashWalletService.startShieldSync = jest
    .fn()
    .mockResolvedValue({ errorMessage: null })
  zcashWalletService.stopShieldSync = jest
    .fn()
    .mockResolvedValue({ errorMessage: null })
  mockUseAccountSyncStatus.mockReturnValue({
    isSyncing: false,
    syncStatus: undefined,
    hasSyncFailed: false,
    ...sync,
  })
  const { container } = render(
    <ShieldSyncStatus
      account={mockZecAccount}
      chainTipStatus={{ latestScannedBlock, chainTip: 1000 }}
      {...props}
    />,
    renderComponentOptionsWithMockStore(store),
  )
  return { container, zcashWalletService }
}

describe('ShieldSyncStatus', () => {
  it('is empty if no block is missing, even after a failed sync', () => {
    expect(renderStatus({}).container).toBeEmptyDOMElement()
    expect(
      renderStatus({}, { hasSyncFailed: true }).container,
    ).toBeEmptyDOMElement()
  })

  it('is empty while the chain tip loads', () => {
    expect(
      renderStatus({ chainTipStatus: undefined }).container,
    ).toBeEmptyDOMElement()
  })

  it("doesn't offer a sync for a pending balance without new blocks", () => {
    renderStatus({ pendingBalance: 'pending' })
    expect(screen.getByText('pending')).toBeInTheDocument()
    expect(
      screen.queryByText(S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON),
    ).not.toBeInTheDocument()
  })

  it.each([
    [1005, `${S.BRAVE_WALLET_BLOCKS_BEHIND} 5`, false],
    [3000, `${S.BRAVE_WALLET_OUT_OF_SYNC_BLOCKS_BEHIND_TITLE} 2,000`, true],
  ])('offers a sync at block %s', async (chainTip, text, hasWarning) => {
    const { container, zcashWalletService } = renderStatus({
      chainTipStatus: { latestScannedBlock, chainTip },
    })
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(!!container.querySelector('leo-icon')).toBe(hasWarning)
    expect(container.querySelector('leo-progressbar')).toBeNull()

    await clickButton(S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON)
    expect(zcashWalletService.startShieldSync).toHaveBeenCalledWith(
      mockZecAccount.accountId,
      0,
    )
  })

  it("offers a sync if the chain tip can't be loaded", () => {
    renderStatus({ chainTipStatus: null })
    expect(
      screen.getByText(S.BRAVE_WALLET_OUT_OF_SYNC_TITLE),
    ).toBeInTheDocument()
    expect(
      screen.getByText(S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON),
    ).toBeInTheDocument()
  })

  it.each([undefined, { latestScannedBlock, chainTip: 1005 }])(
    'offers another sync after a failed one at chain tip %j',
    (chainTipStatus) => {
      renderStatus({ chainTipStatus }, { hasSyncFailed: true })
      expect(screen.getByText(S.BRAVE_WALLET_SYNC_FAILED)).toBeInTheDocument()
      expect(
        screen.getByText(S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON),
      ).toBeInTheDocument()
    },
  )

  it('opens the account in a tab when the panel offers a sync', async () => {
    const createTab = jest.spyOn(chrome.tabs, 'create').mockImplementation()
    const { zcashWalletService } = renderStatus(
      { chainTipStatus: { latestScannedBlock, chainTip: 3000 } },
      {},
      true,
    )

    await clickButton(S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON)
    expect(createTab).toHaveBeenCalledWith(
      {
        url: `brave://wallet${makeAccountRoute(
          mockZecAccount,
          AccountPageTabs.AccountAssetsSub,
        )}`,
      },
      expect.anything(),
    )
    expect(zcashWalletService.startShieldSync).not.toHaveBeenCalled()
  })

  it('shows a sync before the first status comes', () => {
    const { container } = renderStatus(
      { chainTipStatus: undefined },
      { isSyncing: true },
    )
    expect(
      screen.getByText(S.BRAVE_WALLET_SYNC_ACCOUNT_BUTTON_IN_PROGRESS),
    ).toBeInTheDocument()
    expect(container.querySelector('leo-progressbar')).toHaveProperty(
      'progress',
      0,
    )
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_BLOCKS_BEHIND)
  })

  it('can pause a sync', async () => {
    const { container, zcashWalletService } = renderStatus(
      { chainTipStatus: { latestScannedBlock, chainTip: 3000 } },
      { isSyncing: true, syncStatus: { scannedRanges: 1, totalRanges: 4 } },
    )
    expect(
      screen.getByText(`${S.BRAVE_WALLET_SYNCING_PERCENT} 25`),
    ).toBeInTheDocument()
    expect(
      screen.getByText(`${S.BRAVE_WALLET_BLOCKS_BEHIND} 2,000`),
    ).toBeInTheDocument()
    expect(container.querySelector('leo-progressbar')).toHaveProperty(
      'progress',
      0.25,
    )

    await clickButton(S.BRAVE_WALLET_PAUSE)
    expect(zcashWalletService.stopShieldSync).toHaveBeenCalledWith(
      mockZecAccount.accountId,
    )
  })
})
