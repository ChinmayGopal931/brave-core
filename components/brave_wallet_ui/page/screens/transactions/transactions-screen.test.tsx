// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, fireEvent, render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// utils
import getAPIProxy from '../../../common/async/bridge'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockZecAccount,
  mockZecMainnetNetwork,
  mockZecTestnetNetwork,
} from '$wallet/common/constants/mocks'
import {
  mockReceivedPayment,
  mockZecSendTransaction,
} from '$wallet/stories/mock-data/mock-transaction-info'

// components
import { TransactionsScreen } from './transactions-screen'

const { txHash, zcashTokenType, createdTime } = mockReceivedPayment

const receivedPayments = {
  payments: [
    {
      txId: txHash,
      zcashTokenType,
      amount: BigInt(12345678),
      blockTime: createdTime,
    },
  ],
  errorMessage: null,
}

const renderScreen = async (props: {
  transactionInfos?: BraveWallet.TransactionInfo[]
  path?: string
  getReceivedPayments?: () => Promise<typeof receivedPayments>
}) => {
  const {
    transactionInfos = [],
    path = '/',
    getReceivedPayments = async () => receivedPayments,
  } = props
  const store = createMockStore(
    { walletStateOverride: { isZCashShieldedTransactionsEnabled: true } },
    {
      accountInfos: [mockAccount, mockZecAccount],
      networks: [mockZecMainnetNetwork, mockZecTestnetNetwork],
      transactionInfos,
    },
  )
  getAPIProxy().zcashWalletService.getReceivedPayments = getReceivedPayments
  const { container } = await act(async () =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <TransactionsScreen isPortfolio />
      </MemoryRouter>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return container
}

const search = (value: string) =>
  fireEvent.change(screen.getByPlaceholderText(S.BRAVE_WALLET_SEARCH_TEXT), {
    target: { value },
  })

const sentTransaction = mockZecSendTransaction as BraveWallet.TransactionInfo

describe('TransactionsScreen', () => {
  it('lists received payments among the transactions, latest first', async () => {
    const container = await renderScreen({
      transactionInfos: [sentTransaction],
    })
    expect(container).toHaveTextContent(
      new RegExp(
        `${S.BRAVE_WALLET_TRANSACTION_RECEIVED}.*${S.BRAVE_WALLET_TRANSACTION_SENT}`,
      ),
    )
  })

  it("doesn't wait for received payments to list the transactions", async () => {
    let resolve = (_: typeof receivedPayments) => {}
    const container = await renderScreen({
      transactionInfos: [sentTransaction],
      getReceivedPayments: () =>
        new Promise((_resolve) => (resolve = _resolve)),
    })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_TRANSACTION_SENT)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_TRANSACTION_RECEIVED)

    await act(async () => resolve(receivedPayments))
    expect(container).toHaveTextContent(S.BRAVE_WALLET_TRANSACTION_RECEIVED)
  })

  it("doesn't call the list empty while received payments load", async () => {
    const container = await renderScreen({
      getReceivedPayments: () => new Promise(() => {}),
    })
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_NO_TRANSACTIONS_YET)
  })

  it('lists a transfer between own accounts once', async () => {
    const container = await renderScreen({
      transactionInfos: [{ ...sentTransaction, txHash }],
    })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_TRANSACTION_SENT)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_TRANSACTION_RECEIVED)
  })

  it.each([
    [BraveWallet.Z_CASH_MAINNET, true],
    [BraveWallet.Z_CASH_TESTNET, false],
  ])('only lists payments of the network %s', async (chainId, isListed) => {
    const container = await renderScreen({ path: `/?chainId=${chainId}` })
    expect(!!screen.queryByText('+0.12345678 ZEC')).toBe(isListed)
    expect(container.textContent).toContain(
      isListed
        ? S.BRAVE_WALLET_TRANSACTION_RECEIVED
        : S.BRAVE_WALLET_NO_TRANSACTIONS_YET,
    )
  })

  it.each([txHash.toUpperCase(), mockZecAccount.name, 'zcash'])(
    'finds a received payment by %s',
    async (value) => {
      await renderScreen({})
      search('nothing like this')
      expect(screen.queryByText('+0.12345678 ZEC')).toBeNull()
      expect(
        screen.getByText(S.BRAVE_WALLET_CONNECT_HARDWARE_SEARCH_NOTHING_FOUND),
      ).toBeInTheDocument()

      search(value)
      expect(screen.getByText('+0.12345678 ZEC')).toBeInTheDocument()
    },
  )

  it('opens the details of a received payment', async () => {
    await renderScreen({ transactionInfos: [sentTransaction] })
    expect(screen.queryByText(S.BRAVE_WALLET_SHOW_MEMO)).toBeNull()

    await act(async () => screen.getByText('+0.12345678 ZEC').click())
    expect(screen.getByText(S.BRAVE_WALLET_SHOW_MEMO)).toBeInTheDocument()
    expect(screen.getByText(txHash)).toBeInTheDocument()
  })
})
