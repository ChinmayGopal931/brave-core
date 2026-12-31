// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { render, screen } from '@testing-library/react'

// Types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'

// Constants
import { MAX_UINT256 } from '$wallet/common/constants/magics'

// Utils
import { getAPIProxy } from '../../../common/async/bridge'
import {
  deserializeTransaction, //
} from '$wallet/utils/model-serialization-utils'
import {
  createMockStore,
  renderComponentOptionsWithMockStore,
} from '$wallet/utils/test-utils'

// Mocks
import { mockAccount, mockSolanaAccount } from '$wallet/common/constants/mocks'
import {
  mockUSDCoin, //
} from '$wallet/stories/mock-data/mock-asset-options'
import {
  mockEthMainnet,
  mockSolanaMainnetNetwork,
  mockSolanaTestnetNetwork,
} from '$wallet/stories/mock-data/mock-networks'
import {
  mockedErc20ApprovalTransaction,
  mockSolanaTransactionInfo,
} from '$wallet/stories/mock-data/mock-transaction-info'

// Components
import { ConfirmRevokePanel } from './confirm_revoke_panel'

jest.mock('$web-common/locale', () =>
  jest.requireActual('$wallet/stories/mock-data/mock-locale'),
)

const CONTRACT = '0x1111111111111111111111111111111111111111'
const TOKEN = '0x2222222222222222222222222222222222222222'

const makeSolanaDelegate = (
  tokenAccount: string,
  delegate: string,
  delegatedAmount: string,
): BraveWallet.SolanaTokenDelegate => ({
  tokenAccount,
  delegate,
  delegatedAmount,
  mint: 'SolanaTokenMint',
  tokenProgramId: '',
  balance: delegatedAmount,
  decimals: 6,
})

const renderPanel = (
  allowance: string,
  tx?: Partial<SerializableTransactionInfo>,
) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      networks: [
        mockEthMainnet,
        mockSolanaTestnetNetwork,
        mockSolanaMainnetNetwork,
      ],
      transactionInfos: [
        deserializeTransaction({
          ...mockedErc20ApprovalTransaction,
          txArgs: [CONTRACT, '0x0'],
          effectiveRecipient: TOKEN,
          ...tx,
        }),
      ],
    },
  )
  const { braveWalletService, jsonRpcService } = getAPIProxy()
  braveWalletService.discoverEthAllowances = jest
    .fn()
    .mockResolvedValue({ allowances: [], incompleteChainIds: [] })
  jsonRpcService.getERC20TokenAllowance = jest
    .fn()
    .mockResolvedValue({ allowance, error: BraveWallet.ProviderError.kSuccess })
  jsonRpcService.getEthTokenInfo = jest.fn().mockResolvedValue({
    token: { ...mockUSDCoin, contractAddress: TOKEN, symbol: 'NEW' },
    error: BraveWallet.ProviderError.kSuccess,
  })
  jsonRpcService.getCode = jest.fn().mockResolvedValue({
    bytecode: '0xef0100' + CONTRACT.slice(2),
    error: BraveWallet.ProviderError.kSuccess,
  })
  jsonRpcService.getSolanaTokenDelegates = jest
    .fn()
    .mockImplementation(async (_, chainId) => ({
      delegates:
        chainId === mockSolanaMainnetNetwork.chainId
          ? [
              makeSolanaDelegate('first', 'FirstDelegate', '1000000'),
              makeSolanaDelegate('second', 'SecondDelegate', '2000000'),
            ]
          : [makeSolanaDelegate('second', 'TestnetDelegate', '3000000')],
      error: BraveWallet.SolanaProviderError.kSuccess,
    }))
  return render(
    <ConfirmRevokePanel />,
    renderComponentOptionsWithMockStore(store),
  )
}

describe('ConfirmRevokePanel', () => {
  it('shows the right amount of a token that the wallet does not know', async () => {
    renderPanel('0x1e8480')
    expect(await screen.findByText('2 NEW')).toBeInTheDocument()
    expect(screen.getByText('0x1111***1111')).toBeInTheDocument()
    expect(
      screen.getByText(`${S.BRAVE_WALLET_REVOKE_TOKEN_HEADING} NEW`),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        `${S.BRAVE_WALLET_REVOKE_CONTRACT_DESCRIPTION} NEW ${mockAccount.name}`,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(S.BRAVE_WALLET_CONTRACT)).toBeInTheDocument()
  })

  it('shows that there is no limit', async () => {
    renderPanel(MAX_UINT256)
    expect(
      await screen.findByText(`${S.BRAVE_WALLET_APPROVALS_UNLIMITED} NEW`),
    ).toBeInTheDocument()
  })

  it('shows who can use the token account on Solana', async () => {
    renderPanel('', {
      ...mockSolanaTransactionInfo,
      txType: BraveWallet.TransactionType.SolanaRevokeTokenDelegate,
      txDataUnion: {
        ...mockSolanaTransactionInfo.txDataUnion,
        solanaTxData: {
          ...mockSolanaTransactionInfo.txDataUnion.solanaTxData!,
          toWalletAddress: 'second',
          tokenAddress: 'SolanaTokenMint',
        },
      },
    })
    expect(await screen.findByText('Seco***gate')).toBeInTheDocument()
    expect(screen.getByText('2 Sola***Mint')).toBeInTheDocument()
    // Often a person, not a contract.
    expect(
      screen.getByText(
        `${S.BRAVE_WALLET_REVOKE_ADDRESS_DESCRIPTION} Sola***Mint ${mockSolanaAccount.name}`,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(S.BRAVE_WALLET_ADDRESS)).toBeInTheDocument()
  })

  it('shows the contract that acts for an account', async () => {
    renderPanel('', {
      txType: BraveWallet.TransactionType.EthRemoveDelegation,
      txArgs: [],
      effectiveRecipient: mockAccount.address,
    })
    expect(await screen.findByText('0x1111***1111')).toBeInTheDocument()
    for (const text of [
      S.BRAVE_WALLET_REVOKE_ACCOUNT_HEADING,
      `${S.BRAVE_WALLET_REVOKE_ACCOUNT_DESCRIPTION} ${mockAccount.name}`,
      S.BRAVE_WALLET_REVOKE_WHOLE_ACCOUNT,
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
    expect(getAPIProxy().jsonRpcService.getCode).toHaveBeenCalledWith(
      mockAccount.address,
      BraveWallet.CoinType.ETH,
      mockEthMainnet.chainId,
    )
  })
})
