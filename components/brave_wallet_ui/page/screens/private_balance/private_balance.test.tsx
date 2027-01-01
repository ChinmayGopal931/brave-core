// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, cleanup, render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// hooks
import {
  getWalletShieldHandler,
  useShieldedBalance,
} from '$wallet/common/hooks/use_shielded_balance'

// utils
import * as features from '$wallet/utils/feature_utils'
import { getAPIProxy } from '../../../common/async/bridge'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import { PRIVACY_POOLS } from '$wallet/utils/shield_utils'
import { clickButton, getButton, typeText } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import { mockAccount } from '$wallet/common/constants/mocks'
import {
  mockEthMainnet,
  mockSepolia,
} from '$wallet/stories/mock-data/mock-networks'
import {
  mockShieldDepositTransaction,
  mockShieldedBalance,
} from '$wallet/stories/mock-data/mock-shielded-balance'

// components
import { PrivateBalance } from './private_balance'

jest.mock('$wallet/common/hooks/use_shielded_balance')

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const { TransactionStatus } = BraveWallet

const RECEIVER = '0x2222222222222222222222222222222222222222'
const USDC_POOL_ADDRESS = PRIVACY_POOLS[mockEthMainnet.chainId]!.usdcPool

const selectTab = (name: string) =>
  act(async () => screen.getByText(name).click())

const renderPage = async (props: {
  balance?: BraveWallet.ShieldedBalance
  isUnavailable?: boolean
  depositStatus?: BraveWallet.TransactionStatus
}) => {
  const { balance, depositStatus, isUnavailable = false } = props
  const refresh = jest.fn()
  jest
    .mocked(useShieldedBalance)
    .mockReturnValue({ balance, isUnavailable, refresh })
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount],
      networks: [mockEthMainnet, mockSepolia],
      nativeBalanceRegistry: {
        [mockAccount.address]: { [mockEthMainnet.chainId]: '1' },
      },
      transactionInfos:
        depositStatus === undefined
          ? []
          : [
              deserializeTransaction({
                ...mockShieldDepositTransaction,
                txStatus: depositStatus,
              }),
            ],
    },
  )
  const { txService } = getAPIProxy()
  const sendTransaction = jest
    .fn()
    .mockResolvedValue({ success: true, txMetaId: 'id', errorMessage: '' })
  txService.addUnapprovedEvmTransaction = sendTransaction
  const { container } = await act(async () =>
    render(
      <MemoryRouter>
        <PrivateBalance />
      </MemoryRouter>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return { container, refresh, sendTransaction }
}

/** Sends 25 USDC, and returns how the service answers. */
const sendPayment = async () => {
  let answer = (_: { success: boolean }) => {}
  jest.mocked(getWalletShieldHandler).mockReturnValue({
    preparePayment: async () => ({
      payment: { receives: '24500000', fee: '500000' },
    }),
    sendPayment: () => new Promise((resolve) => (answer = resolve)),
  } as unknown as BraveWallet.WalletShieldHandlerRemote)
  await selectTab(S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_TAB)
  await typeText(S.BRAVE_WALLET_SWAP_TO, RECEIVER)
  await typeText(S.BRAVE_WALLET_SWAP_FROM, '25')
  await clickButton(S.BRAVE_WALLET_PRIVATE_BALANCE_REVIEW)
  await clickButton(`${S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_AMOUNT} 25 USDC`)
  return (success: boolean) => act(async () => answer({ success }))
}

describe('PrivateBalance', () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = jest.fn()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('tells the risk before it offers to move money', async () => {
    await renderPage({ balance: mockShieldedBalance })
    const warning = screen.getByText(
      S.BRAVE_WALLET_PRIVATE_BALANCE_RISK_WARNING,
    )
    const tab = screen.getByText(S.BRAVE_WALLET_PRIVATE_BALANCE_SHIELD_TAB)
    expect(warning.compareDocumentPosition(tab)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('shows no amount before the balance is known', async () => {
    const { container } = await renderPage({})
    expect(container).not.toHaveTextContent('USDC')
    expect(container.querySelector('leo-segmentedcontrol')).toBeNull()
  })

  it('shows no error while it can read the balance', async () => {
    const { container } = await renderPage({ balance: mockShieldedBalance })
    expect(container).toHaveTextContent('99.5 USDC')
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_UNAVAILABLE_ERROR,
    )
  })

  it('keeps the last balance if there is no new one', async () => {
    const { container } = await renderPage({
      balance: mockShieldedBalance,
      isUnavailable: true,
    })
    expect(container).toHaveTextContent('99.5 USDC')
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_UNAVAILABLE_ERROR,
    )
  })

  it('names the network of test money, and offers no Earn there', async () => {
    jest.spyOn(features, 'isEarnEnabled').mockReturnValue(true)
    jest.spyOn(features, 'isGaslessSwapEnabled').mockReturnValue(true)
    const { container } = await renderPage({ balance: mockShieldedBalance })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_PRIVATE_EARN_TAB)
    expect(container).not.toHaveTextContent(mockEthMainnet.chainName)

    cleanup()
    const { container: testPage } = await renderPage({
      balance: { ...mockShieldedBalance, chainId: mockSepolia.chainId },
    })
    expect(testPage).toHaveTextContent(mockSepolia.chainName)
    expect(testPage).not.toHaveTextContent(S.BRAVE_WALLET_PRIVATE_EARN_TAB)
  })

  it('shows a deposit that the pool has not checked yet', async () => {
    const { container } = await renderPage({
      balance: {
        ...mockShieldedBalance,
        totals: { ready: '0', waiting: '24875000' },
      },
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_PRIVATE_BALANCE_WAITING} 24.875 USDC`,
    )
  })

  it.each([
    [
      TransactionStatus.Unapproved,
      S.BRAVE_WALLET_PRIVATE_BALANCE_UNCONFIRMED_DEPOSIT,
    ],
    [
      TransactionStatus.Submitted,
      S.BRAVE_WALLET_PRIVATE_BALANCE_SENDING_DEPOSIT,
    ],
  ])(
    'expects the balance to change with a deposit of status %s',
    async (depositStatus, text) => {
      const { container } = await renderPage({
        balance: mockShieldedBalance,
        depositStatus,
      })
      expect(container).toHaveTextContent(text)
      expect(useShieldedBalance).toHaveBeenLastCalledWith(true)
    },
  )

  it('expects no change after the deposit is confirmed', async () => {
    const { container } = await renderPage({
      balance: mockShieldedBalance,
      depositStatus: TransactionStatus.Confirmed,
    })
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_PRIVATE_BALANCE_SENDING_DEPOSIT,
    )
    expect(useShieldedBalance).toHaveBeenLastCalledWith(false)
  })

  it.each([
    [TransactionStatus.Unapproved, true],
    [TransactionStatus.Submitted, true],
    [TransactionStatus.Confirmed, false],
  ])(
    'blocks the next deposit after one of status %s: %s',
    async (depositStatus, isBlocked) => {
      await renderPage({ balance: mockShieldedBalance, depositStatus })
      await typeText(S.BRAVE_WALLET_SWAP_FROM, '25')
      const { disabled } = getButton(
        `${S.BRAVE_WALLET_PRIVATE_BALANCE_SHIELD_AMOUNT} 25 USDC`,
      )
      expect(disabled).toBe(isBlocked)
    },
  )

  it('reads the balance again after a payment', async () => {
    const { refresh } = await renderPage({ balance: mockShieldedBalance })
    const answer = await sendPayment()
    expect(refresh).not.toHaveBeenCalled()

    await answer(true)
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it.each([
    [true, S.BRAVE_WALLET_PRIVATE_BALANCE_SENT_TITLE],
    [false, S.BRAVE_WALLET_PRIVATE_BALANCE_UNCONFIRMED_PAYMENT_ERROR],
  ])(
    'shows the result of a payment without the form (success: %s)',
    async (success, text) => {
      const { container, refresh } = await renderPage({
        balance: mockShieldedBalance,
      })
      const answer = await sendPayment()
      await selectTab(S.BRAVE_WALLET_PRIVATE_BALANCE_SHIELD_TAB)
      jest
        .mocked(useShieldedBalance)
        .mockReturnValue({ balance: undefined, isUnavailable: true, refresh })
      await answer(success)
      expect(container).not.toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_TAB,
      )
      expect(container).toHaveTextContent(text)

      await clickButton(S.BRAVE_WALLET_BUTTON_DONE)
      expect(container).not.toHaveTextContent(text)
    },
  )

  describe('with a deposit that the pool has not approved', () => {
    const note = {
      value: '24875000',
      isApproved: false,
      deposit: 7,
      depositor: mockAccount.address,
    }
    const TAKE_BACK = S.BRAVE_WALLET_PRIVATE_BALANCE_TAKE_BACK
    const ERROR = S.BRAVE_WALLET_PRIVATE_BALANCE_TAKE_BACK_ERROR

    const mockExit = (transaction: BraveWallet.ShieldTransaction | null) => {
      const createExit = jest.fn().mockResolvedValue({ transaction })
      jest.mocked(getWalletShieldHandler).mockReturnValue({
        createExit,
      } as unknown as BraveWallet.WalletShieldHandlerRemote)
      return createExit
    }

    const renderNote = (depositor = note.depositor) =>
      renderPage({
        balance: { ...mockShieldedBalance, notes: [{ ...note, depositor }] },
      })

    it('does not offer an exit from a stale deposit after a failed sync', async () => {
      const { container } = await renderPage({
        balance: { ...mockShieldedBalance, totals: undefined, notes: [note] },
        isUnavailable: true,
      })
      expect(container).toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_UNAVAILABLE_ERROR,
      )
      expect(container).not.toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_APPROVALS_UNAVAILABLE,
      )
      expect(screen.queryByText(TAKE_BACK)).toBeNull()
    })

    it('allows only public recovery when the approval list is unavailable at unlock', async () => {
      const createExit = mockExit({ to: USDC_POOL_ADDRESS, data: [1] })
      const { container, sendTransaction } = await renderPage({
        balance: { ...mockShieldedBalance, totals: undefined, notes: [note] },
      })
      expect(container).toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_APPROVALS_UNAVAILABLE,
      )
      expect(container).toHaveTextContent('24.875 USDC')
      expect(container).not.toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_WAITING,
      )
      expect(container).not.toHaveTextContent(
        S.BRAVE_WALLET_PRIVATE_BALANCE_SEND_TAB,
      )
      expect(container).not.toHaveTextContent(S.BRAVE_WALLET_PRIVATE_EARN_TAB)
      await clickButton(TAKE_BACK)
      expect(createExit).toHaveBeenCalledWith(note.deposit)
      expect(sendTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          from: mockAccount.accountId,
          to: USDC_POOL_ADDRESS,
        }),
      )
    })

    it('takes it back to the account that made it', async () => {
      const createExit = mockExit({ to: USDC_POOL_ADDRESS, data: [1] })
      const { container, sendTransaction } = await renderNote()
      await clickButton(TAKE_BACK)
      expect(createExit).toHaveBeenCalledWith(7)
      expect(sendTransaction).toHaveBeenCalledTimes(1)
      expect(sendTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          chainId: mockEthMainnet.chainId,
          from: mockAccount.accountId,
          to: USDC_POOL_ADDRESS,
          value: '0x0',
          data: [1],
        }),
      )
      expect(container).not.toHaveTextContent(ERROR)
    })

    it('tells if that is not possible right now', async () => {
      mockExit(null)
      const { container, sendTransaction } = await renderNote()
      await clickButton(TAKE_BACK)
      expect(sendTransaction).not.toHaveBeenCalled()
      expect(container).toHaveTextContent(ERROR)
    })

    it('needs the account that made it', async () => {
      await renderNote(RECEIVER)
      expect(getButton(TAKE_BACK)).toBeDisabled()
    })

    it('does not offer it for an approved deposit', async () => {
      const { container } = await renderPage({ balance: mockShieldedBalance })
      expect(container).not.toHaveTextContent(TAKE_BACK)
    })
  })
})
