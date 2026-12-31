// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import type WalletApiProxy from '$wallet/common/wallet_api_proxy'
import type { EarnOption } from '$wallet/options/earn_options'

// utils
import { encodeCall } from '$wallet/utils/abi_utils'

/** In bytes. Every stake on Solana has such an account. */
export const STAKE_ACCOUNT_SIZE = 200

export const readFromNetwork = async <T>(
  { jsonRpcService }: WalletApiProxy,
  { chainId, coin }: EarnOption,
  method: string,
  params: unknown[] = [],
): Promise<T> => {
  const { errorMessage, result } = await jsonRpcService.readFromNetwork(
    chainId,
    coin,
    method,
    JSON.stringify(params),
  )
  if (errorMessage) {
    throw new Error(errorMessage)
  }
  return JSON.parse(result)
}

export const callContract = (
  api: WalletApiProxy,
  option: EarnOption,
  to: string,
  selector: string,
  ...args: Array<string | bigint>
) =>
  readFromNetwork<string>(api, option, 'eth_call', [
    { to, data: encodeCall(selector, ...args) },
    'latest',
  ])
