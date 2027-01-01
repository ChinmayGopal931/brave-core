// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import {
  isWalletLockdownModeOn,
  observeWalletTorState,
} from '../hooks/use_wallet_privacy'
import { createTrezorBridge } from '../hardware/trezor/trezor-bridge-transport'
import { TrezorErrorsCodes } from '../hardware/trezor/trezor-messages'
import { EthTrezorDefaultHardwareImportScheme } from '../hardware/types'
import { getTrezorHardwareKeyring } from './hardware_keyrings'

jest.mock('../hooks/use_wallet_privacy')
jest.mock('../hardware/trezor/trezor-bridge-transport', () => ({
  ...jest.requireActual('../hardware/trezor/trezor-bridge-transport'),
  createTrezorBridge: jest.fn(),
}))

const torStatus = BraveWallet.WalletTorStatus.kConnected

describe('getTrezorHardwareKeyring', () => {
  const stopObserving = jest.fn()
  let frame: HTMLIFrameElement

  beforeEach(() => {
    frame = document.createElement('iframe')
    document.body.appendChild(frame)
    jest.mocked(createTrezorBridge).mockResolvedValue(frame)
    jest.mocked(observeWalletTorState).mockReturnValue(stopObserving)
  })

  const setLockdownMode = (isOn: boolean) => {
    jest.mocked(isWalletLockdownModeOn).mockResolvedValue(isOn)
    jest
      .mocked(observeWalletTorState)
      .mock.lastCall?.[0]({ torStatus, isLockdownModeOn: isOn })
  }

  it('closes the frame once lockdown mode is on', async () => {
    setLockdownMode(false)
    const keyring = await getTrezorHardwareKeyring()
    setLockdownMode(false)
    expect(await getTrezorHardwareKeyring()).toBe(keyring)
    expect(createTrezorBridge).toHaveBeenCalledTimes(1)
    expect(frame.isConnected).toBe(true)

    setLockdownMode(true)
    expect(frame.isConnected).toBe(false)
    expect(stopObserving).toHaveBeenCalledTimes(1)
    const error = {
      success: false,
      error: S.BRAVE_WALLET_TREZOR_LOCKDOWN_MODE_ERROR,
      code: TrezorErrorsCodes.LockdownMode,
    }
    const path = "m/44'/60'/0'/0/0"
    const blocked = await getTrezorHardwareKeyring()
    expect(await blocked.getDeviceName()).toEqual(error)
    expect(
      await blocked.getAccounts(0, 1, EthTrezorDefaultHardwareImportScheme),
    ).toEqual(error)
    expect(await blocked.signPersonalMessage(path, 'message')).toEqual(error)
    expect(createTrezorBridge).toHaveBeenCalledTimes(1)

    jest.mocked(isWalletLockdownModeOn).mockResolvedValue(false)
    await getTrezorHardwareKeyring()
    expect(createTrezorBridge).toHaveBeenCalledTimes(2)
  })
})
