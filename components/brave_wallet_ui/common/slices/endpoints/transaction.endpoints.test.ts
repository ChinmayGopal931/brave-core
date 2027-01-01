// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'
import { getAPIProxy } from '../../async/bridge'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  mockTransactionInfo, //
} from '$wallet/stories/mock-data/mock-transaction-info'

// hooks
import { isWalletLockdownModeOn } from '../../hooks/use_wallet_privacy'
import { useApproveHardwareTransactionMutation } from '../api.slice'

jest.mock('../../hooks/use_wallet_privacy')

const trezorAccount: BraveWallet.AccountInfo = {
  ...mockAccount,
  accountId: {
    ...mockAccount.accountId,
    kind: BraveWallet.AccountKind.kHardware,
    uniqueKey: 'trezor account',
  },
  hardware: {
    deviceId: 'trezor',
    path: "m/44'/60'/0'/0/0",
    vendor: BraveWallet.HardwareVendor.kTrezor,
  },
}

describe('transaction endpoints', () => {
  it('keeps the transaction of a Trezor in lockdown mode', async () => {
    jest.mocked(isWalletLockdownModeOn).mockResolvedValue(true)
    const store = createMockStore(
      {},
      { accountInfos: [mockAccount, trezorAccount] },
    )
    const api = getAPIProxy()
    api.ethTxManagerProxy.getNonceForHardwareTransaction = jest
      .fn()
      .mockResolvedValue({ nonce: '0x1' })
    const rejectTransaction = jest.fn()
    api.txService.rejectTransaction = rejectTransaction

    const { result } = renderHook(
      () => useApproveHardwareTransactionMutation(),
      renderHookOptionsWithMockStore(store),
    )
    const [approveHardwareTransaction] = result.current
    const answer = await act(() =>
      approveHardwareTransaction({
        ...mockTransactionInfo,
        fromAccountId: trezorAccount.accountId,
      }),
    )

    expect(answer).toEqual({ data: { success: false } })
    expect(store.getState().panel.hardwareWalletCode).toBe('lockdownMode')
    expect(rejectTransaction).not.toHaveBeenCalled()
  })
})
