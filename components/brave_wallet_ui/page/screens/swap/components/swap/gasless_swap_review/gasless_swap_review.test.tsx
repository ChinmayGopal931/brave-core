// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'

// Types
import { LOCAL_STORAGE_KEYS } from '$wallet/common/constants/local-storage-keys'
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

import { useSwap } from '$wallet/page/screens/swap/hooks/useSwap'
import { Swap } from '$wallet/page/screens/swap/swap'

// Components
import { GaslessSwapReview, PendingGaslessSwaps } from './gasless_swap_review'

// Only mount the review and its real containing modal.
jest.mock('$wallet/page/screens/swap/hooks/useSwap', () => ({
  useSwap: jest.fn(),
}))
jest.mock(
  '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper',
  () => ({
    __esModule: true,
    default: () => null,
  }),
)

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
  const { container, unmount } = render(
    <GaslessSwapReview
      swap={swap}
      onSign={onSign}
      onClose={onClose}
    />,
    renderComponentOptionsWithMockStore(store),
  )
  return { container, dispatch, onSign, onClose, unmount }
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

const receiptsKey = LOCAL_STORAGE_KEYS.PENDING_GASLESS_SWAPS
const getReceipts = () =>
  JSON.parse(window.localStorage.getItem(receiptsKey) ?? '[]')

describe('GaslessSwapReview', () => {
  beforeEach(() => {
    window.localStorage.removeItem(receiptsKey)
  })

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

  it.each([
    ['Escape', false],
    ['the panel backdrop', true],
  ] as const)(
    'keeps the order open on %s while the relay response is pending',
    async (_, isPanel) => {
      const store = createMockStore({ uiStateOverride: { isPanel } })
      const { swapService } = getAPIProxy()
      let finish!: (result: { txHash: string }) => void
      swapService.submitGaslessSwap = jest.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = resolve
          }),
      )
      swapService.getStatus = jest.fn().mockResolvedValue({
        response: { status: BraveWallet.Gate3SwapStatusCode.kPending },
        error: null,
        errorString: '',
      })
      const onCloseGaslessSwap = jest.fn()
      jest.mocked(useSwap).mockReturnValue({
        gaslessSwap: createMockGaslessSwap(),
        onSignGaslessSwap: jest.fn(),
        onCloseGaslessSwap,
        quoteOptions: [],
        availableProvidersForSwap: [BraveWallet.SwapProvider.kAuto],
        selectedProvider: BraveWallet.SwapProvider.kAuto,
      } as unknown as ReturnType<typeof useSwap>)
      const { container } = render(
        <Swap />,
        renderComponentOptionsWithMockStore(store),
      )
      const dismiss = () => {
        if (isPanel) {
          // The backdrop is the element just before the sheet.
          const sheet = Array.from(container.children).find((child) =>
            child.querySelector('leo-progressring'),
          )
          fireEvent.click(sheet!.previousElementSibling!)
        } else {
          fireEvent.keyDown(document, { key: 'Escape' })
        }
      }
      await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
      expect(swapService.submitGaslessSwap).toHaveBeenCalledTimes(1)
      dismiss()
      expect(onCloseGaslessSwap).not.toHaveBeenCalled()
      await act(async () => finish({ txHash: '0x1' }))
      dismiss()
      expect(onCloseGaslessSwap).toHaveBeenCalledTimes(1)
    },
  )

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

  it.each(['network error', 'missing hash'])(
    'checks the route before allowing a retry after a %s',
    async (failure) => {
      const submitGaslessSwap =
        failure === 'network error'
          ? jest.fn().mockRejectedValue(new Error('offline'))
          : jest.fn().mockResolvedValue({
              txHash: '',
              error: null,
              errorString: 'late',
            })
      jest.spyOn(console, 'log').mockImplementation()
      jest.spyOn(console, 'error').mockImplementation()
      const { container, dispatch } = renderReview(submitGaslessSwap)
      const { swapService } = getAPIProxy()
      swapService.getStatus = jest.fn().mockResolvedValue({
        response: null,
        error: null,
        errorString: 'unknown',
      })

      await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
      expect(submitGaslessSwap).toHaveBeenCalledTimes(1)
      expect(swapService.getStatus).toHaveBeenCalledWith(
        expect.objectContaining({ routeId: 'route', txHash: '' }),
      )
      expectTexts(container, [
        S.BRAVE_WALLET_REVIEW_SWAP,
        S.BRAVE_WALLET_GASLESS_SWAP_FAILED,
      ])
      expect(
        container.querySelector('leo-icon[name="warning-triangle-filled"]'),
      ).not.toBeNull()
      expect(container).not.toHaveTextContent(S.BRAVE_WALLET_SIGN_AND_SWAP)
      expect(dispatch).toHaveBeenCalledWith(refreshBalances)
    },
  )

  it('cannot sign a restored order again after it completes', async () => {
    window.localStorage.setItem(
      receiptsKey,
      JSON.stringify([{ routeId: 'route', txHash: '0x1' }]),
    )
    const submit = submitSuccessfully()
    const { container } = renderReview(submit)
    expect(
      await screen.findByText(S.BRAVE_WALLET_SWAP_COMPLETE),
    ).toBeInTheDocument()
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_SIGN_AND_SWAP)
    expect(submit).not.toHaveBeenCalled()
    expect(getReceipts()).toEqual([])
  })

  it('resumes a pending order by hash in a new popup and refreshes balances', async () => {
    const submit = submitSuccessfully()
    const { unmount } = renderReview(
      submit,
      createMockGaslessSwap(),
      BraveWallet.Gate3SwapStatusCode.kPending,
    )
    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    unmount()
    expect(getReceipts()).toEqual([{ routeId: 'route', txHash: '0x1' }])

    const nextStore = createMockStore({})
    const dispatch = jest.spyOn(nextStore, 'dispatch')
    const { swapService } = getAPIProxy()
    swapService.getStatus = jest.fn().mockResolvedValue({
      response: { status: BraveWallet.Gate3SwapStatusCode.kSuccess },
      error: null,
      errorString: '',
    })
    const { container } = render(
      <PendingGaslessSwaps />,
      renderComponentOptionsWithMockStore(nextStore),
    )

    expect(
      await screen.findByText(S.BRAVE_WALLET_SWAP_COMPLETE),
    ).toBeInTheDocument()
    expect(container).toHaveTextContent('0x1')
    expect(swapService.getStatus).toHaveBeenCalledWith(
      expect.objectContaining({ routeId: 'route', txHash: '0x1' }),
    )
    expect(dispatch).toHaveBeenCalledWith(refreshBalances)
    expect(submit).toHaveBeenCalledTimes(1)
    await clickButton(S.BRAVE_WALLET_BUTTON_CLOSE)
    expect(getReceipts()).toEqual([])
  })

  it('retains the route if the popup closes before the relay answers', async () => {
    let finish!: (result: { txHash: string }) => void
    const submit = jest.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    const { unmount } = renderReview(submit)
    await clickButton(S.BRAVE_WALLET_SIGN_AND_SWAP)
    unmount()
    expect(getReceipts()).toEqual([{ routeId: 'route', txHash: '' }])
    const store = createMockStore({})
    const { swapService } = getAPIProxy()
    swapService.getStatus = jest.fn().mockResolvedValue({
      response: { status: BraveWallet.Gate3SwapStatusCode.kPending },
      error: null,
      errorString: '',
    })
    await act(async () => {
      render(
        <PendingGaslessSwaps />,
        renderComponentOptionsWithMockStore(store),
      )
    })
    expect(swapService.getStatus).toHaveBeenCalledWith(
      expect.objectContaining({ routeId: 'route', txHash: '' }),
    )
    await act(async () => finish({ txHash: '0x123' }))
    expect(getReceipts()).toEqual([{ routeId: 'route', txHash: '0x123' }])
    expect(swapService.getStatus).toHaveBeenCalledWith(
      expect.objectContaining({ routeId: 'route', txHash: '0x123' }),
    )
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
