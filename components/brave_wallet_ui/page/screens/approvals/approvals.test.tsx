// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { MemoryRouter } from 'react-router'
import { act, render, screen } from '@testing-library/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import { MAX_UINT256 } from '$wallet/common/constants/magics'

// utils
import { getAPIProxy } from '../../../common/async/bridge'
import { clickButton } from '$wallet/utils/nala_test_utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// mocks
import {
  mockAccount,
  mockFilecoinEVMMMainnetNetwork,
  mockSolanaAccount,
} from '$wallet/common/constants/mocks'
import {
  mockAllowance,
  mockSpenderAddress,
} from '$wallet/stories/mock-data/mock-allowance'
import {
  mockDaiToken,
  mockUSDCoin,
} from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockBNBChainNetwork,
  mockEthMainnet,
  mockSolanaMainnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'

// components
import {
  AccountDelegations, //
} from './components/account_delegations/account_delegations'
import { Approvals } from './approvals'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const { ProviderError, SolanaProviderError } = BraveWallet

const CHECK_ICON = 'leo-icon[name="check-circle-outline"]'
const OTHER_SPENDER = '0x2222222222222222222222222222222222222222'

const makeSearch =
  (...allowances: Array<Partial<BraveWallet.AllowanceInfo>>) =>
  async () => ({
    allowances: allowances.map((item) => ({ ...mockAllowance, ...item })),
    incompleteChainIds: [],
  })

const searchWithUsdc = makeSearch({})

const renderWithService = async (
  element: React.ReactElement,
  props: {
    search?: () => Promise<{
      allowances: BraveWallet.AllowanceInfo[]
      incompleteChainIds: string[]
    }>
    networks?: BraveWallet.NetworkInfo[]
    allowance?: string
    balance?: string
    maxAgeDays?: number
    bytecode?: string
    codeError?: BraveWallet.ProviderError
    unknownToken?: BraveWallet.BlockchainToken
  },
) => {
  const {
    search = makeSearch(),
    networks = [mockEthMainnet, mockSolanaMainnetNetwork],
    allowance = '0x1e8480',
    balance = '0xf4240',
    maxAgeDays = 0,
    bytecode = '0x',
    codeError = ProviderError.kSuccess,
    unknownToken,
  } = props
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      networks,
      transactionInfos: [],
    },
  )
  const { braveWalletService, ethTxManagerProxy, jsonRpcService, txService } =
    getAPIProxy()
  braveWalletService.discoverEthAllowances = search
  jsonRpcService.getERC20TokenAllowance = jest
    .fn()
    .mockResolvedValue({ allowance, error: ProviderError.kSuccess })
  jsonRpcService.getERC20TokenBalance = jest.fn().mockResolvedValue({ balance })
  jsonRpcService.getSolanaTokenDelegates = jest
    .fn()
    .mockResolvedValue({ delegates: [], error: SolanaProviderError.kSuccess })
  jsonRpcService.getMaxContractAge = jest.fn().mockResolvedValue({ maxAgeDays })
  jsonRpcService.getCode = jest
    .fn()
    .mockResolvedValue({ bytecode, error: codeError })
  if (unknownToken) {
    jsonRpcService.getEthTokenInfo = jest.fn().mockResolvedValue({
      token: unknownToken,
      error: ProviderError.kSuccess,
    })
  }
  ethTxManagerProxy.addUnapprovedRemoveDelegationTransaction = jest
    .fn()
    .mockResolvedValue({ success: false, errorMessage: 'error' })
  ethTxManagerProxy.makeERC20ApproveData = jest
    .fn()
    .mockResolvedValue({ success: true, data: [1] })
  txService.addUnapprovedEvmTransaction = jest
    .fn()
    .mockResolvedValue({ success: false, errorMessage: 'error' })
  const { container } = await act(async () =>
    render(
      <MemoryRouter>{element}</MemoryRouter>,
      renderComponentOptionsWithMockStore(store),
    ),
  )
  return container
}

describe('Approvals', () => {
  it('shows a green check if nothing is found and no network is missing', async () => {
    const container = await renderWithService(<Approvals />, {})
    expect(container).toHaveTextContent(S.BRAVE_WALLET_APPROVALS_EMPTY)
    expect(container.querySelector(CHECK_ICON)).toBeInTheDocument()
    expect(container).not.toHaveTextContent('$0.00')
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_APPROVALS_UNSEARCHED_NOTE,
    )
  })

  it('names networks that were not searched completely', async () => {
    const container = await renderWithService(<Approvals />, {
      networks: [mockEthMainnet, mockBNBChainNetwork],
      search: async () => ({
        allowances: [],
        incompleteChainIds: [mockBNBChainNetwork.chainId],
      }),
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_APPROVALS_INCOMPLETE_WARNING} BNB Smart Chain Mainnet`,
    )
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_APPROVALS_EMPTY)
    expect(container.querySelector(CHECK_ICON)).not.toBeInTheDocument()
  })

  it('names networks that cannot be searched', async () => {
    const container = await renderWithService(<Approvals />, {
      networks: [mockEthMainnet, mockFilecoinEVMMMainnetNetwork],
    })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_APPROVALS_EMPTY)
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_APPROVALS_UNSEARCHED_NOTE} Filecoin EVM Mainnet`,
    )
    expect(container.querySelector(CHECK_ICON)).not.toBeInTheDocument()
  })

  it('searches again if the user wants it', async () => {
    const search = jest.fn(makeSearch())
    await renderWithService(<Approvals />, { search })
    await clickButton(S.BRAVE_WALLET_APPROVALS_REFRESH)
    expect(search).toHaveBeenCalledTimes(2)
  })

  it('shows an error if the search fails', async () => {
    const container = await renderWithService(<Approvals />, {
      search: async () => {
        throw new Error()
      },
    })
    expect(container).toHaveTextContent(S.BRAVE_WALLET_APPROVALS_LOAD_ERROR)
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_APPROVALS_EMPTY)
  })

  it('shows what a contract can take', async () => {
    const container = await renderWithService(<Approvals />, {
      search: searchWithUsdc,
    })
    await screen.findByText(
      `${S.BRAVE_WALLET_APPROVALS_AMOUNT_AT_RISK} $3,873.78`,
    )
    expect(container).toHaveTextContent('2 USDC')
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_APPROVALS_TOKENS_AT_RISK} 1 USDC $3,873.78`,
    )
    expect(
      screen.getByText(`${S.BRAVE_WALLET_APPROVALS_AMOUNT_AT_RISK} $3,873.78`),
    ).toBeInTheDocument()
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_APPROVALS_EMPTY)
    expect(container.querySelector(CHECK_ICON)).not.toBeInTheDocument()
  })

  it.each([
    [
      'without a limit',
      { allowance: MAX_UINT256 },
      `${S.BRAVE_WALLET_APPROVALS_UNLIMITED} USDC`,
    ],
    [
      'if the balance is unknown',
      { balance: '' },
      S.BRAVE_WALLET_APPROVALS_BALANCE_UNKNOWN,
    ],
  ])('shows what a contract can take %s', async (_, answers, text) => {
    const container = await renderWithService(<Approvals />, {
      search: searchWithUsdc,
      ...answers,
    })
    expect(container).toHaveTextContent(text)
  })

  it('shows that nothing is at risk if the account has no such token', async () => {
    const container = await renderWithService(<Approvals />, {
      search: searchWithUsdc,
      balance: '0x0',
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_APPROVALS_AMOUNT_AT_RISK} $0.00`,
    )
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_APPROVALS_NOTHING_AT_RISK,
    )
  })

  it.each([
    [1, 'red', S.BRAVE_WALLET_SAFETY_ONE_DAY_OLD_TITLE],
    [30, 'yellow', S.BRAVE_WALLET_SAFETY_ONE_MONTH_OLD_TITLE],
  ])(
    'warns about a contract that is at most %s days old',
    async (maxAgeDays, color, title) => {
      const container = await renderWithService(<Approvals />, {
        search: searchWithUsdc,
        bytecode: '0x6080',
        maxAgeDays,
      })
      const label = container.querySelector('leo-label')
      expect(label).toHaveTextContent(title)
      expect(label).toHaveAttribute('color', color)
    },
  )

  it('shows all contracts that can take an asset', async () => {
    const container = await renderWithService(<Approvals />, {
      search: makeSearch({}, { spenderAddress: OTHER_SPENDER }),
    })
    await clickButton(S.BRAVE_WALLET_APPROVALS_BY_ASSET)
    expect(screen.getAllByText(mockUSDCoin.name)).toHaveLength(1)
    expect(screen.getByTitle(mockSpenderAddress)).toBeInTheDocument()
    expect(screen.getByTitle(OTHER_SPENDER)).toBeInTheDocument()
    expect(container).toHaveTextContent('2 USDC')
  })

  it('asks a token for its name if the wallet does not know it', async () => {
    const container = await renderWithService(<Approvals />, {
      search: makeSearch({
        contractAddress: '0x3333333333333333333333333333333333333333',
      }),
      allowance: MAX_UINT256,
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_APPROVALS_UNLIMITED} MTK`,
    )
  })

  it('shows no number for a token with unknown decimals', async () => {
    const contractAddress = '0x3333333333333333333333333333333333333333'
    const container = await renderWithService(<Approvals />, {
      search: makeSearch({ contractAddress }),
      // What the wallet answers if the contract doesn't.
      unknownToken: {
        ...mockUSDCoin,
        contractAddress,
        name: '',
        symbol: '',
        decimals: 0,
      },
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_APPROVALS_AMOUNT_AT_RISK} 0x3333***3333`,
    )
    expect(container).not.toHaveTextContent('000')
  })

  it.each([
    [
      'a network was not searched completely',
      {
        search: async () => ({
          allowances: [mockAllowance],
          incompleteChainIds: [mockEthMainnet.chainId],
        }),
      },
    ],
    [
      'a network cannot be searched',
      { networks: [mockEthMainnet, mockFilecoinEVMMMainnetNetwork] },
    ],
    [
      'a contract acts for an account',
      { bytecode: '0xef0100' + mockSpenderAddress.slice(2) },
    ],
    [
      'a network does not tell which contracts act for an account',
      { codeError: ProviderError.kInternalError },
    ],
  ])('calls the amount a minimum if %s', async (_, props) => {
    await renderWithService(<Approvals />, { search: searchWithUsdc, ...props })
    expect(
      await screen.findByText(
        `${S.BRAVE_WALLET_APPROVALS_MINIMUM_AT_RISK} $3,873.78`,
      ),
    ).toBeInTheDocument()
  })

  it('shows an error if an approval cannot be revoked', async () => {
    const container = await renderWithService(<Approvals />, {
      search: searchWithUsdc,
    })
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR,
    )
    await clickButton(S.BRAVE_WALLET_APPROVALS_REVOKE)
    expect(
      getAPIProxy().ethTxManagerProxy.makeERC20ApproveData,
    ).toHaveBeenCalledWith(mockSpenderAddress, '0x0')
    expect(container).toHaveTextContent(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR)
  })

  it('adds only one transaction for two clicks', async () => {
    await renderWithService(<Approvals />, { search: searchWithUsdc })
    const { txService } = getAPIProxy()
    txService.addUnapprovedEvmTransaction = jest
      .fn()
      .mockReturnValue(new Promise(() => {}))
    await clickButton(S.BRAVE_WALLET_APPROVALS_REVOKE)
    await clickButton(S.BRAVE_WALLET_APPROVALS_REVOKE)
    expect(txService.addUnapprovedEvmTransaction).toHaveBeenCalledTimes(1)
  })

  it('revokes everything that one contract can take, and nothing else', async () => {
    await renderWithService(<Approvals />, {
      search: makeSearch(
        {},
        { contractAddress: mockDaiToken.contractAddress },
        { spenderAddress: OTHER_SPENDER },
      ),
    })
    const { ethTxManagerProxy, txService } = getAPIProxy()
    const addTransaction = jest.fn().mockResolvedValue({ success: true })
    txService.addUnapprovedEvmTransaction = addTransaction
    expect(
      screen.queryByText(`${S.BRAVE_WALLET_APPROVALS_REVOKE_ALL} 1`),
    ).not.toBeInTheDocument()
    await clickButton(`${S.BRAVE_WALLET_APPROVALS_REVOKE_ALL} 2`)
    expect(addTransaction.mock.calls.map(([{ to }]) => to)).toEqual([
      mockUSDCoin.contractAddress,
      mockDaiToken.contractAddress,
    ])
    expect(ethTxManagerProxy.makeERC20ApproveData).not.toHaveBeenCalledWith(
      OTHER_SPENDER,
      '0x0',
    )
  })
})

describe('AccountDelegations', () => {
  it('shows a green check if no contract is found', async () => {
    const container = await renderWithService(<AccountDelegations />, {})
    expect(container).toHaveTextContent(S.BRAVE_WALLET_DELEGATIONS_EMPTY)
    expect(container.querySelector(CHECK_ICON)).toBeInTheDocument()
  })

  it('names networks that do not answer', async () => {
    const container = await renderWithService(<AccountDelegations />, {
      codeError: ProviderError.kInternalError,
    })
    expect(container).toHaveTextContent(
      `${S.BRAVE_WALLET_APPROVALS_INCOMPLETE_WARNING} Ethereum Mainnet`,
    )
    expect(container).not.toHaveTextContent(S.BRAVE_WALLET_DELEGATIONS_EMPTY)
    expect(container.querySelector(CHECK_ICON)).not.toBeInTheDocument()
  })

  it('shows an error if a contract cannot be removed from an account', async () => {
    const container = await renderWithService(<Approvals />, {
      bytecode: '0xef0100' + mockSpenderAddress.slice(2),
    })
    await clickButton('EIP-7702')
    expect(container).toHaveTextContent(`${mockAccount.name} Ethereum Mainnet`)
    expect(screen.getByTitle(mockSpenderAddress)).toBeInTheDocument()
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR,
    )
    await clickButton(S.BRAVE_WALLET_ACCOUNTS_REMOVE)
    expect(
      getAPIProxy().ethTxManagerProxy.addUnapprovedRemoveDelegationTransaction,
    ).toHaveBeenCalledWith(mockEthMainnet.chainId, mockAccount.accountId)
    expect(container).toHaveTextContent(S.BRAVE_WALLET_CREATE_TRANSACTION_ERROR)
  })
})
