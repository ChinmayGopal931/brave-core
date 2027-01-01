// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { skipToken } from '@reduxjs/toolkit/query/react'

// types
import { BraveWallet } from '$wallet/constants/types'

// constants
import registry from '../constants/registry'

// queries
import {
  useGetAddressByteCodeQuery,
  useGetMaxContractAgeQuery,
} from '../slices/api.slice'

/** Something unusual about a contract. The texts are keys. */
interface ContractWarning {
  isSevere: boolean
  title: string
  description: string
}

/** Tells what is unusual about a contract that wants to be trusted. */
export const useContractWarning = (contract: {
  address: string
  chainId: string
  coin: BraveWallet.CoinType
}): ContractWarning | undefined => {
  // computed
  const args =
    contract.address
    && contract.coin === BraveWallet.CoinType.ETH
    && !(contract.address.toLowerCase() in registry)
      ? contract
      : skipToken

  // queries
  const { currentData: byteCode } = useGetAddressByteCodeQuery(args)
  const { currentData: maxAgeDays } = useGetMaxContractAgeQuery(args)

  if (byteCode === '0x') {
    return {
      isSevere: true,
      title: S.BRAVE_WALLET_SAFETY_NO_CONTRACT_TITLE,
      description: S.BRAVE_WALLET_SAFETY_NO_CONTRACT_DESCRIPTION,
    }
  }
  if (maxAgeDays === 1) {
    return {
      isSevere: true,
      title: S.BRAVE_WALLET_SAFETY_ONE_DAY_OLD_TITLE,
      description: S.BRAVE_WALLET_SAFETY_ONE_DAY_OLD_DESCRIPTION,
    }
  }
  if (maxAgeDays) {
    return {
      isSevere: false,
      title: S.BRAVE_WALLET_SAFETY_ONE_MONTH_OLD_TITLE,
      description: S.BRAVE_WALLET_SAFETY_ONE_MONTH_OLD_DESCRIPTION,
    }
  }
  return undefined
}
