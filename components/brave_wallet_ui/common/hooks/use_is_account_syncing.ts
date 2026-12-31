// Copyright (c) 2025 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import * as React from 'react'
import { skipToken } from '@reduxjs/toolkit/query/react'
import getAPIProxy from '../async/bridge'

// Types
import { BraveWallet } from '../../constants/types'

// Selectors
import { useSafeWalletSelector } from './use-safe-selector'
import { WalletSelectors } from '../selectors'

// Utils
import { isComponentInStorybook } from '../../utils/string-utils'
import { getChainTipStatusFromSync } from '$wallet/utils/zcash_sync_utils'

// Hooks
import { useAppDispatch } from './use-redux'
import {
  useGetIsSyncInProgressQuery,
  useClearChainTipStatusCacheMutation,
  useClearZCashBalanceCacheMutation,
  walletApi,
} from '../slices/api.slice'

const isStorybook = isComponentInStorybook()

interface AccountSync {
  isSyncing: boolean
  syncStatus?: BraveWallet.ZCashShieldSyncStatus
  hasSyncFailed?: boolean
}

/** Follows the sync of a shielded Zcash account. */
export const useAccountSyncStatus = (accountId?: BraveWallet.AccountId) => {
  // State
  // By unique key of the account, because a screen can switch between them.
  const [syncs, setSyncs] = React.useState<Record<string, AccountSync>>({})
  const [clearChainTipStatusCache] = useClearChainTipStatusCacheMutation()
  const [clearZCashBalanceCache] = useClearZCashBalanceCacheMutation()
  const dispatch = useAppDispatch()

  const hasAccount = !!accountId
  const sync = accountId && syncs[accountId.uniqueKey]

  // Selectors
  const isZCashShieldedTransactionsEnabled = useSafeWalletSelector(
    WalletSelectors.isZCashShieldedTransactionsEnabled,
  )

  // Queries
  const { currentData: isSyncAlreadyInProgress } = useGetIsSyncInProgressQuery(
    isZCashShieldedTransactionsEnabled
      && !sync
      && accountId
      && accountId.coin === BraveWallet.CoinType.ZEC
      ? accountId
      : skipToken,
    // A cached "true" would outlive the sync.
    { refetchOnMountOrArgChange: true },
  )

  // Effects
  React.useEffect(() => {
    // Unable to mock mojom for storybook
    if (isStorybook || !hasAccount) {
      return
    }
    const updateSync = (id: BraveWallet.AccountId, sync: AccountSync) =>
      setSyncs((syncs) => ({ ...syncs, [id.uniqueKey]: sync }))

    const zcashWalletServiceObserver =
      new BraveWallet.ZCashWalletServiceObserverReceiver({
        onSyncStart: (id: BraveWallet.AccountId) => {
          updateSync(id, { isSyncing: true })
        },
        onSyncStop: (id: BraveWallet.AccountId) => {
          clearChainTipStatusCache()
          clearZCashBalanceCache()
          updateSync(id, { isSyncing: false })
        },
        onSyncStatusUpdate: (
          id: BraveWallet.AccountId,
          syncStatus: BraveWallet.ZCashShieldSyncStatus,
        ) => {
          updateSync(id, { isSyncing: true, syncStatus })
          // After the sync, the old status shows until the new one is loaded.
          dispatch(
            walletApi.util.updateQueryData('getChainTipStatus', id, () =>
              getChainTipStatusFromSync(syncStatus),
            ),
          )
        },
        onSyncError: (id: BraveWallet.AccountId) => {
          clearChainTipStatusCache()
          clearZCashBalanceCache()
          updateSync(id, { isSyncing: false, hasSyncFailed: true })
        },
      })

    getAPIProxy().zcashWalletService.addObserver(
      zcashWalletServiceObserver.$.bindNewPipeAndPassRemote(),
    )

    return () => zcashWalletServiceObserver.$.close()
  }, [hasAccount, clearChainTipStatusCache, clearZCashBalanceCache, dispatch])

  return {
    isSyncing: sync?.isSyncing ?? !!isSyncAlreadyInProgress,
    syncStatus: sync?.syncStatus,
    hasSyncFailed: !!sync?.hasSyncFailed,
  }
}

export const useIsAccountSyncing = (accountId?: BraveWallet.AccountId) =>
  useAccountSyncStatus(accountId).isSyncing

export default useIsAccountSyncing
