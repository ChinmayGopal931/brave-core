// Copyright (c) 2022 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { Redirect, useParams, useHistory } from 'react-router'
import { skipToken } from '@reduxjs/toolkit/query/react'

// redux
import { useAppDispatch } from '../../../common/hooks/use-redux'

// Selectors
import {
  useSafeUISelector,
  useSafeWalletSelector, //
} from '../../../common/hooks/use-safe-selector'
import { UISelectors, WalletSelectors } from '../../../common/selectors'

// Types
import {
  BraveWallet,
  WalletRoutes,
  AccountModalTypes,
  AccountPageTabs,
  SupportedTestNetworks,
  BitcoinTestnetKeyringIds,
  ZCashTestnetKeyringIds,
  CardanoTestnetKeyringIds,
  ReceivedPayment,
  SerializableTransactionInfo,
} from '../../../constants/types'

// utils
import { formatLocale, getLocale } from '$web-common/locale'
import { addReceivedPayments } from '../../../utils/tx-utils'
import {
  getBalance,
  formatTokenBalanceWithSymbol,
} from '../../../utils/balance-utils'
import { filterNetworksForAccount } from '../../../utils/network-utils'
import {
  makeAccountRoute,
  makeBuyRoute,
  makePortfolioAssetRoute,
} from '../../../utils/routes-utils'
import { makeNetworkAsset } from '../../../options/asset-options'

import Amount from '../../../utils/amount'
import {
  getTokenPriceAmountFromRegistry,
  computeFiatAmount,
  getPriceRequestsForTokens,
} from '../../../utils/pricing-utils'
import {
  selectAllVisibleUserAssetsFromQueryResult, //
} from '../../../common/slices/entities/blockchain-token.entity'
import { getAssetIdKey, isTokenWatchOnly } from '../../../utils/asset-utils'

// Styled Components
import {
  ControlsWrapper,
  AssetsWrapper,
  NFTsWrapper,
  TransactionsWrapper,
  EmptyStateWrapper,
  SyncStatusWrapper,
  ZCashMigrationBannerWrapper,
} from './account_details.style'
import { Column, VerticalSpace, Text } from '$wallet/components/shared/style'
import { EmptyTransactionsIcon } from '../page-screen.styles'
import { NftGrid } from '../nfts/nfts.styles'

// Components
import {
  PortfolioAssetItemLoadingSkeleton, //
} from '$wallet/page/components/portfolio_asset_item/portfolio_asset_item_loading_skeleton'
import { PortfolioAssetItem } from '$wallet/page/components/portfolio_asset_item/portfolio_asset_item'
import {
  AccountDetailsHeader, //
} from '$wallet/page/components/card_headers/account_details_header'
import {
  SegmentedControl, //
} from '../../../components/shared/segmented_control/segmented_control'
import {
  NFTGridViewItem, //
} from '../nfts/components/nft_grid_views/nft_grid_view_item/nft_grid_view_item'
import {
  NftsEmptyState, //
} from '../nfts/components/nfts_empty_state/nfts_empty_state'
import {
  AddOrEditNftModal, //
} from '../../../components/desktop/popup-modals/add-edit-nft-modal/add-edit-nft-modal'
import {
  WalletPageWrapper, //
} from '$wallet/page/components/wallet_page_wrapper/wallet_page_wrapper'
import {
  EmptyTokenListState, //
} from '$wallet/page/components/empty_token_list_state/empty_token_list_state'
import {
  ViewOnBlockExplorerModal, //
} from '../../../components/desktop/popup-modals/view_on_block_explorer_modal/view_on_block_explorer_modal'
import {
  ShieldSyncStatus, //
} from '$wallet/components/shared/shield_sync_status/shield_sync_status'
import {
  ShieldAccountAlert, //
} from './components/shield_account_alert/shield_account_alert'
import {
  VirtualizedTransactionList, //
} from '$wallet/page/components/virtualized_transaction_list/virtualized_transaction_list'
import {
  ShieldZCashAccountModal, //
} from '../../../components/desktop/popup-modals/shield_zcash_account/shield_zcash_account'
import {
  ActivityDetailsModal, //
} from '../../../components/desktop/popup-modals/activity_details_modal/activity_details_modal'
import {
  ZCashMigrationBanner, //
} from '$wallet/page/components/banners/zcash_migration_banner/zcash_migration_banner'

// options
import { AccountDetailsOptions } from '../../../options/nav-options'

// Hooks
import useInterval from '../../../common/hooks/interval'
import {
  useAddHiddenAccountMutation,
  useGetDefaultFiatCurrencyQuery,
  useGetVisibleNetworksQuery,
  useGetUserTokensRegistryQuery,
  useGetTransactionsQuery,
  useGetChainTipStatusQuery,
  useGetZCashAccountInfoQuery,
  useGetZCashBalanceQuery,
  useClearChainTipStatusCacheMutation,
  useGetIsShieldingAvailableQuery,
} from '../../../common/slices/api.slice'
import {
  querySubscriptionOptions60s, //
} from '../../../common/slices/constants'
import {
  usePersistedTokenSpotPricesQuery, //
} from '../../../common/hooks/use-persisted-spot-prices'
import {
  useBalancesFetcher, //
} from '../../../common/hooks/use-balances-fetcher'
import { useExplorer } from '../../../common/hooks/explorer'
import { useReceivedPayments } from '../../../common/hooks/use_received_payments'
import {
  useFindBuySupportedToken, //
} from '../../../common/hooks/use-multi-chain-buy-assets'
import { useRoute } from '../../../common/hooks/use_route'

// Actions
import { AccountsTabActions } from '../../reducers/accounts-tab-reducer'
import { useAccountsQuery } from '../../../common/slices/api.slice.extra'

const INDIVIDUAL_TESTNET_ACCOUNT_KEYRING_IDS = [
  ...BitcoinTestnetKeyringIds,
  BraveWallet.KeyringId.kFilecoinTestnet,
  ...ZCashTestnetKeyringIds,
  ...CardanoTestnetKeyringIds,
]

const removedNFTsRouteOptions = AccountDetailsOptions.filter(
  (option) => option.id !== 'nfts',
)

const coinSupportsNFTs = (coin: BraveWallet.CoinType) => {
  return [BraveWallet.CoinType.ETH, BraveWallet.CoinType.SOL].includes(coin)
}

const coinSupportsAssets = (coin: BraveWallet.CoinType) => {
  return [BraveWallet.CoinType.ETH, BraveWallet.CoinType.SOL].includes(coin)
}

export const AccountDetails = () => {
  // safe selectors
  const assetAutoDiscoveryCompleted = useSafeWalletSelector(
    WalletSelectors.assetAutoDiscoveryCompleted,
  )
  const isZCashShieldedTransactionsEnabled = useSafeWalletSelector(
    WalletSelectors.isZCashShieldedTransactionsEnabled,
  )
  const isSidePanel = useSafeUISelector(UISelectors.isSidePanel)

  // mutations
  const [addHiddenAccount] = useAddHiddenAccountMutation()

  // routing
  const { accountId: addressOrUniqueKey, selectedTab } = useParams<{
    accountId: string
    selectedTab?: string
  }>()
  const history = useHistory()

  // redux
  const dispatch = useAppDispatch()

  // queries
  const { accounts, hasData: hasAccountsData } = useAccountsQuery()
  const selectedAccount = React.useMemo(() => {
    return accounts.find(
      (account) =>
        account.accountId.uniqueKey === addressOrUniqueKey
        || account.address.toLowerCase() === addressOrUniqueKey?.toLowerCase(),
    )
  }, [accounts, addressOrUniqueKey])

  const { data: defaultFiatCurrency } = useGetDefaultFiatCurrencyQuery()
  const { data: networkList = [] } = useGetVisibleNetworksQuery()
  const { userVisibleTokensInfo } = useGetUserTokensRegistryQuery(undefined, {
    selectFromResult: (result) => ({
      userVisibleTokensInfo: selectAllVisibleUserAssetsFromQueryResult(result),
    }),
  })
  const { data: unsortedTransactionList = [] } = useGetTransactionsQuery(
    selectedAccount
      ? {
          accountId: selectedAccount.accountId,
          chainId: null,
          coinType: selectedAccount.accountId.coin,
        }
      : skipToken,
    { skip: !selectedAccount },
  )
  const { receivedPayments } = useReceivedPayments(
    selectedAccount ? [selectedAccount] : [],
  )
  const { data: zcashAccountInfo } = useGetZCashAccountInfoQuery(
    isZCashShieldedTransactionsEnabled
      && selectedAccount?.accountId.coin === BraveWallet.CoinType.ZEC
      ? selectedAccount.accountId
      : skipToken,
  )

  const isShieldedAccount =
    isZCashShieldedTransactionsEnabled
    && !!zcashAccountInfo
    && !!zcashAccountInfo.accountShieldBirthday

  const { data: chainTipStatus } = useGetChainTipStatusQuery(
    isShieldedAccount && selectedAccount
      ? selectedAccount.accountId
      : skipToken,
  )

  const [clearChainTipStatusCache] = useClearChainTipStatusCacheMutation()

  const retryChainTipStatus = React.useCallback(async () => {
    await clearChainTipStatusCache()
  }, [clearChainTipStatusCache])

  useInterval(retryChainTipStatus, 60000, 60000)

  const { data: zcashBalance } = useGetZCashBalanceQuery(
    isShieldedAccount && selectedAccount
      ? {
          accountId: selectedAccount.accountId,
        }
      : skipToken,
  )

  const zcashAccountIds = accounts
    .filter((account) => account.accountId.coin === BraveWallet.CoinType.ZEC)
    .map((account) => account.accountId)

  const { data: isShieldingAvailable } = useGetIsShieldingAvailableQuery(
    isZCashShieldedTransactionsEnabled && zcashAccountIds
      ? zcashAccountIds
      : skipToken,
  )

  // state
  const [showAddNftModal, setShowAddNftModal] = React.useState<boolean>(false)
  const [showViewOnBlockExplorerModal, setShowViewOnBlockExplorerModal] =
    React.useState<boolean>(false)
  const [selectedTransaction, setSelectedTransaction] = React.useState<
    SerializableTransactionInfo | ReceivedPayment
  >()
  const [showShieldAccountModal, setShowShieldAccountModal] =
    React.useState<boolean>(false)

  // Computed
  const canShieldAccount =
    isZCashShieldedTransactionsEnabled
    && selectedAccount?.accountId.coin === BraveWallet.CoinType.ZEC
    && isShieldingAvailable
    && zcashAccountInfo
    && !zcashAccountInfo.accountShieldBirthday

  // custom hooks & memos
  const networksFilteredByAccountsCoinType = React.useMemo(() => {
    return !selectedAccount
      ? []
      : networkList.filter(
          (network) => network.coin === selectedAccount.accountId.coin,
        )
  }, [networkList, selectedAccount])

  const networkForSelectedAccount = React.useMemo(() => {
    if (!selectedAccount) {
      return
    }
    // BTC, ZEC and FIL use different accounts for testnet.
    // This checks if the selectedAccount is a testnet account
    // and finds the appropriate network to use.
    if (
      INDIVIDUAL_TESTNET_ACCOUNT_KEYRING_IDS.includes(
        selectedAccount.accountId.keyringId,
      )
    )
      return networksFilteredByAccountsCoinType.find((network) =>
        SupportedTestNetworks.includes(network.chainId),
      )
    return networksFilteredByAccountsCoinType.find(
      (network) => !SupportedTestNetworks.includes(network.chainId),
    )
  }, [selectedAccount, networksFilteredByAccountsCoinType])

  const onClickViewOnBlockExplorer = useExplorer(networkForSelectedAccount)
  const { openOrPushRoute } = useRoute()

  // memos
  const transactionList = React.useMemo(() => {
    return addReceivedPayments(unsortedTransactionList, receivedPayments)
  }, [unsortedTransactionList, receivedPayments])

  const accountsTokensList = React.useMemo(() => {
    if (!selectedAccount) {
      return []
    }

    const chainList = filterNetworksForAccount(
      networkList,
      selectedAccount.accountId,
    ).map((network) => network.chainId)
    const list =
      userVisibleTokensInfo.filter((token) =>
        chainList.includes(token?.chainId ?? ''),
      ) ?? []
    return list
  }, [userVisibleTokensInfo, selectedAccount, networkList])

  const pendingZCashBalance = zcashBalance
    ? zcashBalance.orchardPendingBalance + zcashBalance.ironwoodPendingBalance
    : 0
  const pendingBalance =
    pendingZCashBalance > 0 && accountsTokensList.length
      ? formatLocale(S.BRAVE_WALLET_ZCASH_PENDING_BALANCE_TITLE, {
          $1: formatTokenBalanceWithSymbol(
            pendingZCashBalance.toString(),
            accountsTokensList[0].decimals,
            accountsTokensList[0].symbol,
          ),
        })
      : undefined

  const { data: tokenBalancesRegistry, isLoading: isLoadingBalances } =
    useBalancesFetcher(
      selectedAccount && networkList
        ? {
            accounts: [selectedAccount],
            networks: networkList,
          }
        : skipToken,
    )

  const { data: spamTokenBalancesRegistry } = useBalancesFetcher(
    networkList
      ? {
          accounts,
          networks: networkList,
          isSpamRegistry: true,
        }
      : skipToken,
  )

  const nonFungibleTokens = React.useMemo(
    () =>
      accountsTokensList
        .filter(({ isErc721, isNft }) => isErc721 || isNft)
        .filter((token) =>
          new Amount(
            getBalance(
              selectedAccount?.accountId,
              token,
              tokenBalancesRegistry,
            ),
          ).gt(0),
        ),
    [accountsTokensList, selectedAccount, tokenBalancesRegistry],
  )

  const fungibleTokens = React.useMemo(
    () =>
      accountsTokensList
        .filter(
          ({ isErc721, isErc1155, isNft }) => !(isErc721 || isErc1155 || isNft),
        )
        .filter((token) =>
          new Amount(
            getBalance(
              selectedAccount?.accountId,
              token,
              tokenBalancesRegistry,
            ),
          ).gt(0),
        ),
    [accountsTokensList, selectedAccount, tokenBalancesRegistry],
  )

  const tokenPriceRequests = React.useMemo(
    () =>
      getPriceRequestsForTokens(
        fungibleTokens.filter((token) =>
          new Amount(
            getBalance(
              selectedAccount?.accountId,
              token,
              tokenBalancesRegistry,
            ),
          ).gt(0),
        ),
      ),
    [fungibleTokens, selectedAccount, tokenBalancesRegistry],
  )

  const { data: spotPrices = [], isLoading: isLoadingSpotPrices } =
    usePersistedTokenSpotPricesQuery(
      tokenPriceRequests.length && defaultFiatCurrency
        ? { requests: tokenPriceRequests, vsCurrency: defaultFiatCurrency }
        : skipToken,
      querySubscriptionOptions60s,
    )

  const filteredRouteOptions =
    selectedAccount && coinSupportsNFTs(selectedAccount.accountId.coin)
      ? AccountDetailsOptions
      : removedNFTsRouteOptions

  const routeOptions = React.useMemo(() => {
    if (!selectedAccount) return []
    return filteredRouteOptions.map((option) => {
      return {
        ...option,
        route: makeAccountRoute(
          selectedAccount,
          option.route as AccountPageTabs,
        ) as WalletRoutes,
      }
    })
  }, [selectedAccount, filteredRouteOptions])

  const fungibleTokensSortedByValue = React.useMemo(() => {
    if (!selectedAccount || isLoadingSpotPrices || isLoadingBalances) {
      return fungibleTokens
    }
    return [...fungibleTokens].sort(function (a, b) {
      const aBalance = getBalance(
        selectedAccount.accountId,
        a,
        tokenBalancesRegistry,
      )

      const bBalance = getBalance(
        selectedAccount.accountId,
        b,
        tokenBalancesRegistry,
      )

      const aFiatBalance = computeFiatAmount({
        spotPrices,
        value: aBalance,
        token: a,
      })

      const bFiatBalance = computeFiatAmount({
        spotPrices,
        value: bBalance,
        token: b,
      })

      return bFiatBalance.minus(aFiatBalance).toNumber()
    })
  }, [
    selectedAccount,
    spotPrices,
    isLoadingSpotPrices,
    fungibleTokens,
    tokenBalancesRegistry,
    isLoadingBalances,
  ])

  // Methods
  const onRemoveAccount = React.useCallback(() => {
    if (selectedAccount) {
      dispatch(
        AccountsTabActions.setAccountToRemove({
          accountId: selectedAccount.accountId,
          name: selectedAccount.name,
        }),
      )
    }
  }, [selectedAccount, dispatch])

  const onClickMenuOption = React.useCallback(
    (option: AccountModalTypes) => {
      if (option === 'hide' && selectedAccount) {
        void addHiddenAccount({ accountId: selectedAccount.accountId })
        history.push(WalletRoutes.Accounts)
        return
      }
      if (option === 'remove') {
        onRemoveAccount()
        return
      }
      if (
        option === 'explorer'
        // Only show the Block Explorer modal if there is
        // more than 1 network to show and if CoinType is
        // ETH or SOL.
        && networksFilteredByAccountsCoinType.length > 1
        && (selectedAccount?.accountId.coin === BraveWallet.CoinType.ETH
          || selectedAccount?.accountId.coin === BraveWallet.CoinType.SOL)
      ) {
        setShowViewOnBlockExplorerModal(true)
        return
      }
      // Polkadot uses index-based AccountIds, so accountId.address is empty
      // and the displayable address is network-specific. Defer to the modal,
      // which resolves the per-network address.
      if (
        option === 'explorer'
        && selectedAccount?.accountId.coin === BraveWallet.CoinType.DOT
      ) {
        setShowViewOnBlockExplorerModal(true)
        return
      }
      if (option === 'explorer' && selectedAccount?.accountId.address) {
        onClickViewOnBlockExplorer(
          'address',
          selectedAccount.accountId.address,
        )()
        return
      }
      if (option === 'resetBirthday') {
        setShowShieldAccountModal(true)
        return
      }
      dispatch(AccountsTabActions.setShowAccountModal(true))
      dispatch(AccountsTabActions.setAccountModalType(option))
      dispatch(AccountsTabActions.setSelectedAccount(selectedAccount))
    },
    [
      addHiddenAccount,
      dispatch,
      history,
      onRemoveAccount,
      networksFilteredByAccountsCoinType,
      selectedAccount,
      onClickViewOnBlockExplorer,
    ],
  )

  const onSelectAsset = React.useCallback(
    (asset: BraveWallet.BlockchainToken) => {
      history.push(
        makePortfolioAssetRoute(
          asset.isErc721 || asset.isNft || asset.isErc1155,
          getAssetIdKey(asset),
        ),
      )
    },
    [history],
  )

  const showAssetDiscoverySkeleton =
    selectedAccount
    && coinSupportsAssets(selectedAccount.accountId.coin)
    && !assetAutoDiscoveryCompleted

  const onSelectTransaction = React.useCallback(
    (transaction: SerializableTransactionInfo | ReceivedPayment) => {
      setSelectedTransaction(transaction)
    },
    [],
  )

  const onClickDeposit = React.useCallback(() => {
    dispatch(AccountsTabActions.setShowAccountModal(true))
    dispatch(AccountsTabActions.setAccountModalType('deposit'))
    dispatch(AccountsTabActions.setSelectedAccount(selectedAccount))
  }, [dispatch, selectedAccount])

  const assetForNetwork = React.useMemo(() => {
    return makeNetworkAsset(networkForSelectedAccount)
  }, [networkForSelectedAccount])

  const { foundMeldBuyToken } = useFindBuySupportedToken(assetForNetwork)

  const onClickBuy = React.useCallback(() => {
    if (foundMeldBuyToken) {
      openOrPushRoute(makeBuyRoute(foundMeldBuyToken, selectedAccount))
      return
    }
    openOrPushRoute(WalletRoutes.BuyPageStart)
  }, [foundMeldBuyToken, openOrPushRoute, selectedAccount])

  if (!selectedAccount) {
    // Wait for the accounts to load before deciding the account is missing.
    if (!hasAccountsData) {
      return null
    }
    return <Redirect to={WalletRoutes.Accounts} />
  }

  // render
  return (
    <WalletPageWrapper
      wrapContentInBox
      noCardPadding={true}
      useCardInPanel={true}
      cardHeader={
        <AccountDetailsHeader
          account={selectedAccount}
          onClickMenuOption={onClickMenuOption}
          tokenBalancesRegistry={tokenBalancesRegistry}
        />
      }
    >
      {selectedAccount?.accountId.coin === BraveWallet.CoinType.ZEC && (
        <ZCashMigrationBannerWrapper fullWidth={true}>
          <ZCashMigrationBanner />
        </ZCashMigrationBannerWrapper>
      )}
      {isShieldedAccount && (
        <SyncStatusWrapper>
          <ShieldSyncStatus
            account={selectedAccount}
            chainTipStatus={chainTipStatus}
            pendingBalance={pendingBalance}
          />
        </SyncStatusWrapper>
      )}
      {canShieldAccount && <ShieldAccountAlert account={selectedAccount} />}
      <ControlsWrapper
        fullWidth={true}
        isSidePanel={isSidePanel}
      >
        <SegmentedControl navOptions={routeOptions} />
      </ControlsWrapper>

      {selectedTab === AccountPageTabs.AccountAssetsSub && (
        <>
          <AssetsWrapper fullWidth={true}>
            {fungibleTokensSortedByValue.map((asset) => (
              <PortfolioAssetItem
                key={getAssetIdKey(asset)}
                action={() => onSelectAsset(asset)}
                account={selectedAccount}
                assetBalance={
                  isLoadingBalances
                    ? ''
                    : getBalance(
                        selectedAccount.accountId,
                        asset,
                        tokenBalancesRegistry,
                      )
                }
                token={asset}
                spotPrice={
                  spotPrices && !isLoadingSpotPrices
                    ? getTokenPriceAmountFromRegistry(
                        spotPrices,
                        asset,
                      ).format()
                    : ''
                }
                isAccountDetails={true}
              />
            ))}
            {showAssetDiscoverySkeleton && (
              <PortfolioAssetItemLoadingSkeleton />
            )}
          </AssetsWrapper>
          {fungibleTokensSortedByValue.length === 0
            && !isLoadingBalances
            && !isLoadingSpotPrices && (
              <EmptyStateWrapper>
                <EmptyTokenListState
                  onDepositOverride={onClickDeposit}
                  onBuyOverride={onClickBuy}
                />
              </EmptyStateWrapper>
            )}
        </>
      )}

      {selectedTab === AccountPageTabs.AccountNFTsSub
        && (nonFungibleTokens?.length !== 0 ? (
          <NFTsWrapper fullWidth={true}>
            <NftGrid>
              {nonFungibleTokens?.map((nft: BraveWallet.BlockchainToken) => (
                <NFTGridViewItem
                  key={getAssetIdKey(nft)}
                  token={nft}
                  onSelectAsset={() => onSelectAsset(nft)}
                  isTokenHidden={false}
                  isTokenSpam={false}
                  isWatchOnly={isTokenWatchOnly(
                    nft,
                    accounts,
                    tokenBalancesRegistry,
                    spamTokenBalancesRegistry,
                  )}
                />
              ))}
            </NftGrid>
          </NFTsWrapper>
        ) : (
          <EmptyStateWrapper>
            <NftsEmptyState onImportNft={() => setShowAddNftModal(true)} />
          </EmptyStateWrapper>
        ))}

      {selectedTab === AccountPageTabs.AccountTransactionsSub && (
        <>
          {transactionList.length !== 0 ? (
            <TransactionsWrapper fullWidth={true}>
              <VirtualizedTransactionList
                transactionList={transactionList}
                onSelectTransaction={onSelectTransaction}
              />
            </TransactionsWrapper>
          ) : (
            <Column
              alignItems='center'
              justifyContent='center'
              fullHeight={true}
            >
              <EmptyTransactionsIcon />
              <Text
                textColor='primary'
                textSize='16px'
                isBold={true}
              >
                {getLocale(S.BRAVE_WALLET_NO_TRANSACTIONS_YET)}
              </Text>
              <VerticalSpace space='10px' />
              <Text
                textSize='14px'
                textColor='tertiary'
                isBold={false}
              >
                {getLocale(S.BRAVE_WALLET_NO_TRANSACTIONS_YET_DESCRIPTION)}
              </Text>
            </Column>
          )}
        </>
      )}

      {showViewOnBlockExplorerModal && (
        <ViewOnBlockExplorerModal
          account={selectedAccount}
          onClose={() => setShowViewOnBlockExplorerModal(false)}
        />
      )}

      {showAddNftModal && (
        <AddOrEditNftModal
          onClose={() => setShowAddNftModal(false)}
          onHideForm={() => setShowAddNftModal(false)}
        />
      )}

      {selectedTransaction && (
        <ActivityDetailsModal
          onClose={() => setSelectedTransaction(undefined)}
          transaction={selectedTransaction}
        />
      )}
      {showShieldAccountModal && (
        <ShieldZCashAccountModal
          account={selectedAccount}
          onClose={() => {
            setShowShieldAccountModal(false)
          }}
        />
      )}
    </WalletPageWrapper>
  )
}
