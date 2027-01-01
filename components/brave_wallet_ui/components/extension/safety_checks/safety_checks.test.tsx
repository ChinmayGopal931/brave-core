// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { act, render } from '@testing-library/react'

// Types
import {
  BraveWallet,
  SerializableTransactionInfo,
} from '$wallet/constants/types'

// constants
import { MAX_UINT256 } from '$wallet/common/constants/magics'

// Hooks
import { useWalletSiteInfo } from '$wallet/common/hooks/use_wallet_site_info'
import {
  useWalletTorStatus, //
} from '$wallet/common/hooks/use_wallet_tor_status'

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
  createMockContractCall,
  mockSolanaTransactionInfo,
} from '$wallet/stories/mock-data/mock-transaction-info'
import {
  mockUniswapOriginInfo, //
} from '$wallet/stories/mock-data/mock-origin-info'

// Components
import {
  SiteSafetyChecks,
  SpenderSafetyChecks,
  TransactionSafetyChecks,
} from './safety_checks'

jest.mock('$wallet/common/hooks/use_wallet_site_info')
jest.mock('$wallet/common/hooks/use_wallet_tor_status')

const { TransactionStatus, TransactionType, WalletTorStatus } = BraveWallet

const CONTRACT = '0x1111111111111111111111111111111111111111'
const FRIEND = '0x1234567890abcdef1234567890abcdef12345678'
const LOOKALIKE = '0x1234aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa5678'
const TOKEN = '0x3333333333333333333333333333333333333333'

const makeTransaction = (
  to: string,
  overrides?: Partial<SerializableTransactionInfo>,
) =>
  createMockContractCall(
    { to, value: '0x0', data: [] },
    { txStatus: TransactionStatus.Confirmed, ...overrides },
  )

const contractCall = makeTransaction(CONTRACT)
const paymentToFriend = makeTransaction(TOKEN, {
  txType: TransactionType.ERC20Transfer,
  effectiveRecipient: FRIEND,
})

interface Answers {
  bytecode?: string
  maxAgeDays?: number
  isPrivateWindow?: boolean | Promise<boolean>
  nftOwner?: string
}

const renderChecks = async (
  element: React.ReactElement,
  pastTransactions: SerializableTransactionInfo[] = [],
  answers: Answers = {},
) => {
  const store = createMockStore(
    {},
    {
      accountInfos: [mockAccount, mockSolanaAccount],
      transactionInfos: pastTransactions.map((tx, index) =>
        deserializeTransaction({ ...tx, id: index.toString() }),
      ),
    },
  )
  const {
    bytecode = '0x6080',
    maxAgeDays = 0,
    isPrivateWindow = false,
    nftOwner: ownerAddress = '',
  } = answers
  const { braveWalletService, jsonRpcService } = getAPIProxy()
  braveWalletService.isPrivateWindow = async () => ({
    isPrivateWindow: await isPrivateWindow,
  })
  jsonRpcService.getCode = jest.fn().mockResolvedValue({ bytecode, error: 0 })
  jsonRpcService.getERC721OwnerOf = jest
    .fn()
    .mockResolvedValue({ ownerAddress })
  jsonRpcService.getMaxContractAge = jest.fn().mockResolvedValue({ maxAgeDays })
  const { container } = await act(async () =>
    render(element, renderComponentOptionsWithMockStore(store)),
  )
  return container
}

const renderTransaction = (
  transaction: SerializableTransactionInfo,
  pastTransactions?: SerializableTransactionInfo[],
  answers?: Answers,
) =>
  renderChecks(
    <TransactionSafetyChecks
      transaction={transaction}
      ownAccountName={undefined}
    />,
    pastTransactions,
    answers,
  )

describe('TransactionSafetyChecks', () => {
  it('calls a contract new, and not an address without payments', async () => {
    const container = await renderTransaction(contractCall)
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE,
    )
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_NEW_ADDRESS_TITLE,
    )
  })

  it.each([
    ['called', contractCall],
    [
      'approved',
      makeTransaction(TOKEN, {
        txType: TransactionType.ERC20Approve,
        txArgs: [CONTRACT, '0x1'],
      }),
    ],
    [
      'given access to NFTs',
      makeTransaction(TOKEN, {
        txType: TransactionType.ERC721SetApprovalForAll,
        txArgs: [CONTRACT, '0x1'],
      }),
    ],
    [
      'used to send a token',
      makeTransaction(CONTRACT, {
        txType: TransactionType.ERC20Transfer,
        effectiveRecipient: FRIEND,
      }),
    ],
  ])('knows a contract that was %s before', async (_, pastTransaction) => {
    const container = await renderTransaction(contractCall, [pastTransaction])
    expect(container).toBeEmptyDOMElement()
  })

  it('does not know a contract from another network', async () => {
    const container = await renderTransaction(contractCall, [
      { ...contractCall, chainId: BraveWallet.BASE_MAINNET_CHAIN_ID },
    ])
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE,
    )
  })

  it.each([
    ['a contract', contractCall, S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE],
    ['an address', paymentToFriend, S.BRAVE_WALLET_SAFETY_NEW_ADDRESS_TITLE],
  ])(
    'does not know %s from the transaction that is about to be signed',
    async (_, transaction, title) => {
      const container = await renderTransaction(transaction, [
        { ...transaction, txStatus: TransactionStatus.Unapproved },
      ])
      expect(container).toHaveTextContent(title)
    },
  )

  it('warns about a new contract if the network does not answer', async () => {
    const container = await renderTransaction(contractCall, [], {
      bytecode: '',
    })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE,
    )
  })

  it('checks who gets access to all NFTs, and not their contract', async () => {
    const approval = makeTransaction(TOKEN, {
      txType: TransactionType.ERC721SetApprovalForAll,
      txArgs: [CONTRACT, '0x1'],
    })
    const container = await renderTransaction(approval, [
      makeTransaction(TOKEN),
    ])
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE,
    )
    expect(getAPIProxy().jsonRpcService.getCode).toHaveBeenCalledWith(
      CONTRACT,
      BraveWallet.CoinType.ETH,
      BraveWallet.MAINNET_CHAIN_ID,
    )
  })

  it('warns if an NFT goes to an address that looks like a known one', async () => {
    const container = await renderTransaction(
      makeTransaction(TOKEN, {
        txType: TransactionType.ERC721SafeTransferFrom,
        effectiveRecipient: LOOKALIKE,
      }),
      [paymentToFriend],
    )
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_SIMILAR_ADDRESS_TITLE,
    )
  })

  it('knows an address that got a payment', async () => {
    const container = await renderTransaction(paymentToFriend, [
      paymentToFriend,
    ])
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_PAID_ADDRESS_TITLE,
    )
  })

  it.each([
    [
      TransactionType.ETHSend,
      LOOKALIKE,
      S.BRAVE_WALLET_SAFETY_SIMILAR_ADDRESS_TITLE,
    ],
    [TransactionType.Other, CONTRACT, S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE],
  ])(
    'checks the called address if the recipient is unknown (type %s)',
    async (txType, to, title) => {
      const container = await renderTransaction(
        makeTransaction(to, { txType, effectiveRecipient: undefined }),
        [paymentToFriend],
      )
      expect(container).toHaveTextContent(title)
    },
  )

  it('says nothing if there is no address to check', async () => {
    // Creates a contract.
    expect(await renderTransaction(makeTransaction(''))).toBeEmptyDOMElement()
    // Can call many programs.
    expect(
      await renderTransaction({
        ...mockSolanaTransactionInfo,
        txType: TransactionType.SolanaDappSignAndSendTransaction,
      }),
    ).toBeEmptyDOMElement()
  })
})

describe('SpenderSafetyChecks', () => {
  const renderSpender = (allowance: string, answers: Answers) =>
    renderChecks(
      <SpenderSafetyChecks
        spender={CONTRACT}
        chainId={BraveWallet.MAINNET_CHAIN_ID}
        tokenAddress={TOKEN}
        allowance={allowance}
      />,
      [],
      answers,
    )

  it('shows all that is unusual', async () => {
    const container = await renderSpender(MAX_UINT256, { maxAgeDays: 1 })
    for (const title of [
      S.BRAVE_WALLET_SAFETY_ONE_DAY_OLD_TITLE,
      S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE,
      S.BRAVE_WALLET_SAFETY_NO_LIMIT_TITLE,
    ]) {
      expect(container).toHaveTextContent(title)
    }
  })

  it.each([
    ['there is one', '0x64', ''],
    ['the amount is the ID of an NFT', MAX_UINT256, mockAccount.address],
  ])('misses no limit if %s', async (_, allowance, nftOwner) => {
    const container = await renderSpender(allowance, { nftOwner })
    expect(container).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_NEW_CONTRACT_TITLE,
    )
    expect(container).not.toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_NO_LIMIT_TITLE,
    )
  })

  it.each([
    [1, 'warning-circle-filled'],
    [30, 'warning-triangle-filled'],
  ])(
    'shows how risky a contract is that is at most %s days old',
    async (maxAgeDays, icon) => {
      const container = await renderSpender('0x64', { maxAgeDays })
      expect(container.querySelector('leo-icon')).toHaveAttribute('name', icon)
    },
  )
})

describe('SiteSafetyChecks', () => {
  const newSiteInfo = {
    isPopular: false,
    similarHost: undefined,
    visitCount: 0,
    firstVisitTime: undefined,
  }

  beforeEach(() => {
    jest.mocked(useWalletSiteInfo).mockReturnValue(newSiteInfo)
    jest.mocked(useWalletTorStatus).mockReturnValue({
      torStatus: WalletTorStatus.kConnected,
      isLockdownModeOn: false,
    })
  })

  const renderSite = (isPrivateWindow: Answers['isPrivateWindow']) =>
    renderChecks(<SiteSafetyChecks originInfo={mockUniswapOriginInfo} />, [], {
      isPrivateWindow,
    })

  it('says nothing until the browser answers', async () => {
    jest.mocked(useWalletSiteInfo).mockReturnValue(undefined)
    expect(await renderSite(false)).toBeEmptyDOMElement()
  })

  it('warns about a website that the history does not have', async () => {
    expect(await renderSite(false)).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_NEW_SITE_TITLE,
    )
    expect(useWalletSiteInfo).toHaveBeenCalledWith(
      mockUniswapOriginInfo.originSpec,
    )
  })

  it('tells in lockdown mode that the website sees the IP address', async () => {
    const title = S.BRAVE_WALLET_SAFETY_SITE_SEES_IP_ADDRESS_TITLE
    expect(await renderSite(false)).not.toHaveTextContent(title)
    jest.mocked(useWalletTorStatus).mockReturnValue({
      torStatus: WalletTorStatus.kConnected,
      isLockdownModeOn: true,
    })
    expect(await renderSite(false)).toHaveTextContent(title)
  })

  it('knows a popular website', async () => {
    jest
      .mocked(useWalletSiteInfo)
      .mockReturnValue({ ...newSiteInfo, isPopular: true })
    expect(await renderSite(false)).toHaveTextContent(
      S.BRAVE_WALLET_SAFETY_POPULAR_SITE_TITLE,
    )
  })

  it('does not judge by the history in a private window', async () => {
    expect(await renderSite(true)).toBeEmptyDOMElement()
    // Not even while it isn't known yet what kind of window it is.
    expect(await renderSite(new Promise(() => {}))).toBeEmptyDOMElement()
  })
})
