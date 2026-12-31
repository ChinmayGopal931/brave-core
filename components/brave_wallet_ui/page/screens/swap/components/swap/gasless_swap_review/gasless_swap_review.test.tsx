// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render, screen } from '@testing-library/react'

// Types
import { BraveWallet } from '$wallet/constants/types'

// Utils
import { getAPIProxy } from '../../../../../../common/async/bridge'
import { walletApi } from '$wallet/common/slices/api.slice'
import { clickButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import {
  createMockGaslessSwap, //
} from '$wallet/stories/mock-data/mock-gasless-swap'
import { mockEthMainnet } from '$wallet/stories/mock-data/mock-networks'

// Components
import { GaslessSwapReview } from './gasless_swap_review'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const renderReview = (
  submitGaslessSwap: jest.Mock,
  swap = createMockGaslessSwap(),
  status = BraveWallet.Gate3SwapStatusCode.kSuccess,
) => {
  const store = createMockStore({})
  const dispatch = jest.spyOn(store, 'dispatch')
  const { swapService } = getAPIProxy()
  swapService.submitGaslessSwap = submitGaslessSwap
  swapService.getStatus = jest
    .fn()
    .mockResolvedValue({ response: { status }, error: null, errorString: '' })
  const onSign = jest.fn()
  const onClose = jest.fn()
  const { container } = render(
    <GaslessSwapReview
      swap={swap}
      onSign={onSign}
      onClose={onClose}
    />,
    renderComponentOptionsWithMockStore(store),
  )
  return { container, dispatch, onSign, onClose }
}

const submitSuccessfully = () =>
  jest.fn().mockResolvedValue({ txHash: '0x1', error: null, errorString: '' })

const refreshBalances = walletApi.util.invalidateTags([
  'TokenBalances',
  'TokenBalancesForChainId',
])

const expectTexts = (container: HTMLElement, texts: string[]) => {
  for (const text of texts) {
    expect(container).toHaveTextContent(text)
  }
}

describe('GaslessSwapReview', () => {
  it('shows exactly what the user signs', async () => {
    const submitGaslessSwap = submitSuccessfully()
    const { container, onSign } = renderReview(submitGaslessSwap)

    expect(await screen.findByText('12,345.678901 USDC')).toBeInTheDocument()
    expectTexts(container, [
      S.BRAVE_WALLET_REVIEW_SWAP,
      `${S.BRAVE_WALLET_YOU_PAY}12,345.678901 USDC`,
      `${S.BRAVE_WALLET_YOU_GET_ABOUT}12,344.5 DAI`,
      `${S.BRAVE_WALLET_YOU_GET_AT_LEAST}12,222.123456789123456789 DAI`,
      `${S.BRAVE_WALLET_NETWORK_FEE_PAID_FOR_YOU}0.31 USDC`,
      `${S.BRAVE_SWAP_BRAVE_FEE}0.21 USDC`,
      `${S.BRAVE_WALLET_RECIPIENT}${createMockGaslessSwap().order.recipient}`,
      `${S.BRAVE_WALLET_GASLESS_SWAP_TERMS} ETH 12,345.678901 USDC`,
      S.BRAVE_WALLET_BUTTON_CANCEL,
    ])
    expect(container.querySelector('leo-progressring')).toBeNull()
    expect(onSign).not.toHaveBeenCalled()
    expect(submitGaslessSwap).not.toHaveBeenCalled()
  })

  it('sends the order once, even if the user clicks twice', async () => {
    const submitGaslessSwap = jest.fn().mockReturnValue(new Promise(() => {}))
    renderReview(submitGaslessSwap)

    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    expect(submitGaslessSwap).toHaveBeenCalledTimes(1)
  })

  it("can't be closed while it sends the order", async () => {
    const { container, onClose } = renderReview(
      jest.fn().mockReturnValue(new Promise(() => {})),
    )

    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    expectTexts(container, [S.BRAVE_WALLET_SWAPPING])
    expect(container.querySelector('leo-progressring')).not.toBeNull()

    await clickButton(S.BRAVE_WALLET_BUTTON_CANCEL)
    expect(onClose).not.toHaveBeenCalled()
  })

  it("doesn't call an order expired while it is being sent", async () => {
    jest.useFakeTimers()
    const { container } = renderReview(
      jest.fn().mockReturnValue(new Promise(() => {})),
      createMockGaslessSwap(60),
    )

    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    act(() => jest.advanceTimersByTime(61_000))
    expectTexts(container, [S.BRAVE_WALLET_SWAPPING])
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_GASLESS_SWAP_EXPIRED)
    jest.useRealTimers()
  })

  it('asks for the status until it is final', async () => {
    jest.useFakeTimers()
    const { container, dispatch } = renderReview(submitSuccessfully())
    const { swapService } = getAPIProxy()
    const getStatus = jest.mocked(swapService.getStatus)
    getStatus.mockResolvedValueOnce({
      response: {
        status: BraveWallet.Gate3SwapStatusCode.kPending,
        internalStatus: '',
        explorerUrl: '',
      },
      error: null,
      errorString: '',
    })

    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    expectTexts(container, [
      S.BRAVE_WALLET_SWAPPING,
      `${S.BRAVE_WALLET_GASLESS_SWAP_PENDING} ${mockEthMainnet.chainName}`,
      S.BRAVE_WALLET_BUTTON_CLOSE,
    ])
    expect(container.querySelector('leo-progressring')).not.toBeNull()
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_SIGN_AND_SWAP)
    expect(getStatus).toHaveBeenCalledTimes(1)
    expect(dispatch).not.toHaveBeenCalledWith(refreshBalances)

    await act(() => jest.advanceTimersByTimeAsync(3000))
    expectTexts(container, [S.BRAVE_WALLET_SWAP_COMPLETE])
    expect(getStatus).toHaveBeenCalledTimes(2)
    expect(dispatch).toHaveBeenCalledWith(refreshBalances)

    await act(() => jest.advanceTimersByTimeAsync(10000))
    expect(getStatus).toHaveBeenCalledTimes(2)
    jest.useRealTimers()
  })

  it('shows when the swap is complete', async () => {
    const submitGaslessSwap = submitSuccessfully()
    const swap = createMockGaslessSwap()
    const { container, onSign, onClose } = renderReview(submitGaslessSwap, swap)

    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    expect(onSign).toHaveBeenCalledTimes(1)
    expect(submitGaslessSwap).toHaveBeenCalledWith(swap.params, swap.route)
    expect(
      await screen.findByText(S.BRAVE_WALLET_SWAP_COMPLETE),
    ).toBeInTheDocument()
    expectTexts(container, [
      S.BRAVE_WALLET_YOU_PAID,
      S.BRAVE_WALLET_YOU_GOT_ABOUT,
      `${S.BRAVE_WALLET_GASLESS_SWAP_COMPLETE} DAI ${swap.order.recipient} ETH`,
    ])
    expect(
      container.querySelector('leo-icon[name="check-circle-filled"]'),
    ).not.toBeNull()

    await clickButton(S.BRAVE_WALLET_BUTTON_CLOSE)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows an error if the swap could not be sent', async () => {
    jest.spyOn(console, 'log').mockImplementation()
    jest.spyOn(console, 'error').mockImplementation()
    const submitGaslessSwap = jest
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ txHash: '', error: null, errorString: 'late' })
    const { container, dispatch } = renderReview(submitGaslessSwap)

    for (const attempts of [1, 2]) {
      await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
      expect(submitGaslessSwap).toHaveBeenCalledTimes(attempts)
      expectTexts(container, [
        S.BRAVE_WALLET_REVIEW_SWAP,
        S.BRAVE_WALLET_GASLESS_SWAP_FAILED,
      ])
      expect(
        container.querySelector('leo-icon[name="warning-triangle-filled"]'),
      ).not.toBeNull()
      expect(dispatch).toHaveBeenCalledWith(refreshBalances)
    }
  })

  it.each([
    BraveWallet.Gate3SwapStatusCode.kFailed,
    BraveWallet.Gate3SwapStatusCode.kRefunded,
  ])('shows an error if the swap ends with status %s', async (status) => {
    renderReview(submitSuccessfully(), createMockGaslessSwap(), status)

    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    expect(
      await screen.findByText(S.BRAVE_WALLET_GASLESS_SWAP_FAILED),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(S.BRAVE_WALLET_SIGN_AND_SWAP),
    ).not.toBeInTheDocument()
  })

  it('cannot be signed after the deadline', async () => {
    renderReview(submitSuccessfully(), createMockGaslessSwap(-1))

    expect(
      await screen.findByText(S.BRAVE_WALLET_GASLESS_SWAP_EXPIRED),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(S.BRAVE_WALLET_SIGN_AND_SWAP),
    ).not.toBeInTheDocument()
  })
})
