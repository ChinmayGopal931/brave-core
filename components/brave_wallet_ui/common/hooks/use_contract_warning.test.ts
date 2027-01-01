// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook, waitFor } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// mocks
import { mockSolanaAccount } from '../constants/mocks'

// utils
import { getAPIProxy } from '../async/bridge'
import {
  createMockStore,
  renderHookOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// hooks
import { useContractWarning } from './use_contract_warning'

const { CoinType, MAINNET_CHAIN_ID, ProviderError } = BraveWallet

const NEW_CONTRACT = '0x1111111111111111111111111111111111111111'
const OTHER_CONTRACT = '0x2222222222222222222222222222222222222222'

const renderWarning = (
  answers: { bytecode?: string; maxAgeDays?: number },
  contract: { address: string; coin?: BraveWallet.CoinType } = {
    address: NEW_CONTRACT,
  },
) => {
  const store = createMockStore({}, {})
  const { jsonRpcService } = getAPIProxy()
  const { bytecode = '0x6080', maxAgeDays = 0 } = answers
  jsonRpcService.getCode = jest
    .fn()
    .mockResolvedValue({ bytecode, error: ProviderError.kSuccess })
  jsonRpcService.getMaxContractAge = jest.fn().mockResolvedValue({ maxAgeDays })
  return {
    jsonRpcService,
    ...renderHook(
      ({ address, coin = CoinType.ETH }: typeof contract) =>
        useContractWarning({ address, chainId: MAINNET_CHAIN_ID, coin }),
      { ...renderHookOptionsWithMockStore(store), initialProps: contract },
    ),
  }
}

describe('useContractWarning', () => {
  it.each([
    [
      { bytecode: '0x' },
      { isSevere: true, title: S.BRAVE_WALLET_SAFETY_NO_CONTRACT_TITLE },
    ],
    [
      { maxAgeDays: 1 },
      { isSevere: true, title: S.BRAVE_WALLET_SAFETY_ONE_DAY_OLD_TITLE },
    ],
    [
      { maxAgeDays: 30 },
      { isSevere: false, title: S.BRAVE_WALLET_SAFETY_ONE_MONTH_OLD_TITLE },
    ],
  ])('warns if the network answers %j', async (answers, warning) => {
    const { result } = renderWarning(answers)
    await waitFor(() => expect(result.current).toMatchObject(warning))
  })

  it('has nothing to say about an old contract', async () => {
    const { jsonRpcService, result } = renderWarning({})
    await waitFor(() =>
      expect(jsonRpcService.getMaxContractAge).toHaveBeenCalledWith(
        NEW_CONTRACT,
        MAINNET_CHAIN_ID,
      ),
    )
    expect(result.current).toBeUndefined()
  })

  it.each([
    ['there is no address', { address: '' }],
    [
      'it is on Solana',
      { address: mockSolanaAccount.address, coin: CoinType.SOL },
    ],
    [
      'the wallet knows it',
      { address: '0x000000000022D473030F116dDEE9F6B43aC78BA3' },
    ],
  ])('asks nothing about a contract if %s', async (_, contract) => {
    const { jsonRpcService, result } = await act(async () =>
      renderWarning({ bytecode: '0x' }, contract),
    )
    expect(jsonRpcService.getCode).not.toHaveBeenCalled()
    expect(jsonRpcService.getMaxContractAge).not.toHaveBeenCalled()
    expect(result.current).toBeUndefined()
  })

  it('forgets the previous contract, also if a request fails', async () => {
    const { jsonRpcService, rerender, result } = renderWarning({
      maxAgeDays: 1,
    })
    await waitFor(() => expect(result.current).toBeDefined())
    jsonRpcService.getMaxContractAge = jest.fn().mockRejectedValue(new Error())
    rerender({ address: OTHER_CONTRACT })
    expect(result.current).toBeUndefined()
    await waitFor(() =>
      expect(jsonRpcService.getMaxContractAge).toHaveBeenCalled(),
    )
    expect(result.current).toBeUndefined()
  })
})
