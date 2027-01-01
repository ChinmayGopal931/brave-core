// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  getWalletShieldHandler, //
} from '$wallet/common/hooks/use_shielded_balance'

// utils
import { getAPIProxy } from '../../../../../common/async/bridge'
import {
  clickButton,
  getButton,
  getInput,
  typeText,
} from '$wallet/utils/nala_test_utils'
import { PRIVACY_POOLS } from '$wallet/utils/shield_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockEthAccount,
  mockSolanaAccount,
} from '$wallet/common/constants/mocks'
import { mockUSDCoin } from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockEthMainnet,
  mockSepolia,
} from '$wallet/stories/mock-data/mock-networks'
import {
  mockShieldDeposit,
  mockShieldedBalance,
} from '$wallet/stories/mock-data/mock-shielded-balance'

// components
import { ShieldForm } from './shield_form'

jest.mock('$wallet/common/hooks/use_shielded_balance')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const { ProviderError } = BraveWallet

const approval: BraveWallet.ShieldTransaction = {
  to: PRIVACY_POOLS[mockEthMainnet.chainId]!.usdc,
  data: [1],
}

/** An empty balance stands for a request that failed. */
const getBalanceResponse = (balance: string) => ({
  balance,
  error: balance ? ProviderError.kSuccess : ProviderError.kInternalError,
  errorMessage: balance ? '' : 'No answer',
})

const renderForm = async (props: {
  network?: BraveWallet.NetworkInfo
  usdcBalance?: string
  etherBalance?: string
  /** Undefined stands for a request that failed. */
  allowance?: string
  transactions?: BraveWallet.ShieldTransaction[]
}) => {
  const {
    network = mockEthMainnet,
    usdcBalance = '150000000',
    etherBalance = '1',
    transactions = [approval, mockShieldDeposit],
  } = props
  const allowance = 'allowance' in props ? props.allowance : '0x0'
  const createDeposit = jest.fn().mockResolvedValue({ transactions })
  jest.mocked(getWalletShieldHandler).mockReturnValue({
    createDeposit,
  } as unknown as BraveWallet.WalletShieldHandlerRemote)
  const store = createMockStore(
    {},
    {
      accountInfos: [mockSolanaAccount, mockAccount, mockEthAccount],
      networks: [network],
      blockchainTokens: [
        {
          ...mockUSDCoin,
          chainId: network.chainId,
          contractAddress: PRIVACY_POOLS[network.chainId]!.usdc,
        },
      ],
    },
  )
  const { jsonRpcService, txService } = getAPIProxy()
  jsonRpcService.getERC20TokenBalance = jest
    .fn()
    .mockResolvedValue(getBalanceResponse(usdcBalance))
  jsonRpcService.getBalance = jest
    .fn()
    .mockResolvedValue(getBalanceResponse(etherBalance))
  jsonRpcService.getERC20TokenAllowance = jest.fn().mockResolvedValue({
    allowance: allowance ?? '',
    error: allowance ? ProviderError.kSuccess : ProviderError.kInternalError,
    errorMessage: allowance ? '' : 'No answer',
  })
  txService.addUnapprovedEvmTransaction = jest
    .fn()
    .mockResolvedValue({ success: true, errorMessage: '' })
  const { container } = await act(async () =>
    render(
      <MemoryRouter>
        <ShieldForm
          balance={{ ...mockShieldedBalance, chainId: network.chainId }}
          isShielding={false}
        />
      </MemoryRouter>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return { container, createDeposit, jsonRpcService, txService }
}

const getShieldButtonText = (amount: string) =>
  `${S.BRAVE_WALLET_PRIVATE_BALANCE_SHIELD_AMOUNT} ${amount} USDC`

describe('ShieldForm', () => {
  it('adds the approval first, then the deposit', async () => {
    const { container, createDeposit, jsonRpcService, txService } =
      await renderForm({})
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    expect(container.querySelector('leo-alert')).toBeNull()
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_ADDED_AMOUNT}99.5 USDC`,
    )
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_POOL_FEE}0.5 USDC (0.5%)`,
    )

    await clickButton(getShieldButtonText('100'))
    expect(createDeposit).toHaveBeenCalledWith('100000000')
    const { usdc, entrypoint } = PRIVACY_POOLS[mockEthMainnet.chainId]!
    expect(jsonRpcService.getERC20TokenAllowance).toHaveBeenCalledWith(
      usdc,
      mockAccount.address,
      entrypoint,
      mockEthMainnet.chainId,
    )
    const params = { chainId: '0x1', from: mockAccount.accountId, value: '0x0' }
    expect(txService.addUnapprovedEvmTransaction).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ ...params, ...approval, gasLimit: '' }),
    )
    expect(txService.addUnapprovedEvmTransaction).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        ...params,
        ...mockShieldDeposit,
        gasLimit: '0x16e360',
      }),
    )
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('')
  })

  it.each([
    ['5f5e0ff', 2],
    ['5f5e100', 1],
  ])(
    'with an approval of 0x%s left, adds %d transactions for 100 USDC',
    async (allowance, count) => {
      const { txService } = await renderForm({ allowance: `0x${allowance}` })
      await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
      await clickButton(getShieldButtonText('100'))
      expect(txService.addUnapprovedEvmTransaction).toHaveBeenCalledTimes(count)
      expect(txService.addUnapprovedEvmTransaction).toHaveBeenLastCalledWith(
        expect.objectContaining({ ...mockShieldDeposit, gasLimit: '0x16e360' }),
      )
    },
  )

  it('adds no deposit if the current approval is unknown', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { container, txService } = await renderForm({ allowance: undefined })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    await clickButton(getShieldButtonText('100'))
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_DEPOSIT_ERROR,
    )
    expect(txService.addUnapprovedEvmTransaction).not.toHaveBeenCalled()
  })

  it('uses the network of the private balance', async () => {
    const { txService } = await renderForm({ network: mockSepolia })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    await clickButton(getShieldButtonText('100'))
    const { calls } = jest.mocked(txService.addUnapprovedEvmTransaction).mock
    expect(calls.map(([{ chainId }]) => chainId)).toEqual([
      mockSepolia.chainId,
      mockSepolia.chainId,
    ])
  })

  it('adds one deposit, even if the user clicks twice', async () => {
    const { createDeposit } = await renderForm({})
    createDeposit.mockReturnValue(new Promise(() => {}))
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    await clickButton(getShieldButtonText('100'))
    await clickButton(getShieldButtonText('100'))
    expect(createDeposit).toHaveBeenCalledTimes(1)
  })

  it('adds no deposit if the approval cannot be added', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { container, txService } = await renderForm({})
    const addTransaction = jest
      .mocked(txService.addUnapprovedEvmTransaction)
      .mockResolvedValue({ success: false, txMetaId: '', errorMessage: 'no' })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    await clickButton(getShieldButtonText('100'))
    expect(addTransaction).toHaveBeenCalledTimes(1)
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_DEPOSIT_ERROR,
    )
  })

  it('rejects the pending approval if adding the deposit fails', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { container, txService } = await renderForm({})
    const reject = jest.fn().mockResolvedValue({ status: true })
    txService.rejectTransaction = reject
    const add = jest
      .mocked(txService.addUnapprovedEvmTransaction)
      .mockResolvedValueOnce({
        success: true,
        txMetaId: 'approval',
        errorMessage: '',
      })
      .mockResolvedValueOnce({
        success: false,
        txMetaId: '',
        errorMessage: 'Deposit failed',
      })

    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    await clickButton(getShieldButtonText('100'))
    expect(add).toHaveBeenCalledTimes(2)
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_DEPOSIT_ERROR,
    )
    expect(reject).toHaveBeenCalledWith(
      BraveWallet.CoinType.ETH,
      BraveWallet.MAINNET_CHAIN_ID,
      'approval',
    )
  })

  it('warns when an interrupted deposit may have left an approval and allows a retry', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { container, txService } = await renderForm({})
    const reject = jest.fn().mockResolvedValue({ status: false })
    txService.rejectTransaction = reject
    const add = jest
      .mocked(txService.addUnapprovedEvmTransaction)
      .mockResolvedValueOnce({
        success: true,
        txMetaId: 'first approval',
        errorMessage: '',
      })
      .mockRejectedValueOnce(new Error('Disconnected'))

    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    await clickButton(getShieldButtonText('100'))
    expect(reject).toHaveBeenCalledWith(
      BraveWallet.CoinType.ETH,
      BraveWallet.MAINNET_CHAIN_ID,
      'first approval',
    )
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_DEPOSIT_APPROVAL_CLEANUP_ERROR,
    )
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('100')

    await clickButton(getShieldButtonText('100'))
    expect(add).toHaveBeenCalledTimes(4)
    expect(reject).toHaveBeenCalledTimes(1)
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_DEPOSIT_APPROVAL_CLEANUP_ERROR,
    )
    expect(getInput(S.BRAVE_WALLET_SWAP_FROM)).toHaveValue('')
  })

  it('takes the USDC from the chosen account', async () => {
    const { container, jsonRpcService, txService } = await renderForm({})
    jest
      .mocked(jsonRpcService.getERC20TokenBalance)
      .mockResolvedValue(getBalanceResponse('20000000'))
    await act(async () =>
      screen.getByText(`${mockEthAccount.name} (0xf812***37Db)`).click(),
    )
    expect(container.querySelector('[slot="value"]')).toHaveTextContent(
      `${mockEthAccount.name} \u00b7 20 USDC`,
    )

    await typeText(S.BRAVE_WALLET_SWAP_FROM, '20')
    await clickButton(getShieldButtonText('20'))
    const { calls } = jest.mocked(txService.addUnapprovedEvmTransaction).mock
    expect(calls.map(([{ from }]) => from)).toEqual([
      mockEthAccount.accountId,
      mockEthAccount.accountId,
    ])
  })

  it('only offers accounts that can have USDC', async () => {
    await renderForm({})
    expect(screen.queryByText(new RegExp(mockSolanaAccount.name))).toBeNull()
  })

  it('takes no deposit without an amount', async () => {
    await renderForm({})
    expect(
      getButton(`${S.BRAVE_WALLET_PRIVATE_BALANCE_SHIELD_AMOUNT} USDC`),
    ).toBeDisabled()
  })

  it.each(['10', '150'])('takes %s USDC', async (amount) => {
    await renderForm({})
    await typeText(S.BRAVE_WALLET_SWAP_FROM, amount)
    expect(getButton(getShieldButtonText(amount))).toBeEnabled()
  })

  it.each([
    ['5', `${S.BRAVE_WALLET_MINIMUM_AMOUNT} 10 USDC`],
    ['151', S.BRAVE_WALLET_SWAP_INSUFFICIENT_BALANCE],
  ])('does not take %s USDC', async (amount, error) => {
    const { container } = await renderForm({})
    await typeText(S.BRAVE_WALLET_SWAP_FROM, amount)
    expect(container).toHaveTextContent(error)
    expect(getButton(getShieldButtonText(amount))).toBeDisabled()
  })

  it('offers the round amounts that the account has', async () => {
    await renderForm({ usdcBalance: '100000000' })
    expect(getButton('500')).toBeDisabled()

    await clickButton('100')
    expect(getButton(getShieldButtonText('100'))).toBeEnabled()
  })

  it("doesn't show the balance of another account", async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { container, jsonRpcService } = await renderForm({
      etherBalance: '0',
    })
    for (const request of [
      jsonRpcService.getBalance,
      jsonRpcService.getERC20TokenBalance,
    ]) {
      jest.mocked(request).mockResolvedValue(getBalanceResponse(''))
    }
    await act(async () =>
      screen.getByText(`${mockEthAccount.name} (0xf812***37Db)`).click(),
    )
    expect(container.querySelector('[slot="value"]')?.textContent).toBe(
      mockEthAccount.name,
    )
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_SWAP_FOR_ETH_HINT)
  })

  it('shows no balance if it is unknown', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const { container } = await renderForm({ usdcBalance: '' })
    expect(container.querySelector('[slot="value"]')).toHaveTextContent(
      mockAccount.name,
    )
    expect(container.querySelector('[slot="value"]')).not.toHaveTextContent(
      'USDC',
    )
    expect(getButton('25')).toBeDisabled()
  })

  it('asks for ETH if the account cannot pay the network fee', async () => {
    const { container } = await renderForm({ etherBalance: '0' })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_SWAP_FOR_ETH_HINT} ${mockAccount.name}`,
    )
    expect(getButton(getShieldButtonText('100'))).toBeDisabled()
  })

  it('shows an error if the browser cannot make the deposit', async () => {
    const { container, txService } = await renderForm({ transactions: [] })
    await typeText(S.BRAVE_WALLET_SWAP_FROM, '100')
    await clickButton(getShieldButtonText('100'))
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_DEPOSIT_ERROR,
    )
    expect(txService.addUnapprovedEvmTransaction).not.toHaveBeenCalled()
  })
})
