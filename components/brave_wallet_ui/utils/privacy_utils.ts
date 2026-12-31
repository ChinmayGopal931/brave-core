// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

/** Everything that one company has learned with all of its servers. */
export interface ServerOperator {
  domain: string
  name: string
  servers: Array<{ host: string; requestCount: number }>
  requestCount: number
  sawIpAddress: boolean
  accounts: string[]
}

const OPERATOR_NAMES: Record<string, string> = {
  'brave.com': 'Brave',
  'coingecko.com': 'CoinGecko',
  'glif.io': 'Glif',
  'meld.io': 'Meld',
  'p2p.org': 'P2P.org',
  'torproject.org': 'Tor Project',
}

/** What servers are for that don't belong to a network. */
export const SERVER_PURPOSES: Record<string, string> = {
  'api-meld.wallet.brave.com': S.BRAVE_WALLET_PRIVACY_SERVER_BUY,
  'assets.cgproxy.brave.com': S.BRAVE_WALLET_PRIVACY_SERVER_COIN_PICTURES,
  'assets.coingecko.com': S.BRAVE_WALLET_PRIVACY_SERVER_COIN_PICTURES,
  'check.torproject.org': S.BRAVE_WALLET_PRIVACY_SERVER_IP_ADDRESSES,
  'coin-images.coingecko.com': S.BRAVE_WALLET_PRIVACY_SERVER_COIN_PICTURES,
  'gate3.wallet.brave.com': S.BRAVE_WALLET_PRIVACY_SERVER_PRICES_AND_SWAPS,
}

/** Tells whether the wallet sends its requests only through Tor. */
export const isTorOn = (status: BraveWallet.WalletTorStatus | undefined) =>
  status === BraveWallet.WalletTorStatus.kBlocked
  || status === BraveWallet.WalletTorStatus.kConnecting
  || status === BraveWallet.WalletTorStatus.kConnected

const unique = <T>(items: T[]) => Array.from(new Set(items))

/** Returns the whole host if it isn't known which company it belongs to. */
const getDomain = (host: string) =>
  Object.keys(OPERATOR_NAMES).find((domain) =>
    `.${host}`.endsWith(`.${domain}`),
  ) ?? host

const countRequests = (serverLogs: BraveWallet.WalletServerLog[]) =>
  serverLogs.reduce((sum, log) => sum + log.requestCount, 0)

/** Merges the servers of each company. The one that knows most comes first. */
export const groupServersByOperator = (
  serverLogs: BraveWallet.WalletServerLog[],
): ServerOperator[] => {
  return unique(serverLogs.map((log) => getDomain(log.host)))
    .map((domain) => {
      const logs = serverLogs.filter((log) => getDomain(log.host) === domain)
      return {
        domain,
        name: OPERATOR_NAMES[domain] ?? domain,
        servers: unique(logs.map((log) => log.host)).map((host) => ({
          host,
          requestCount: countRequests(logs.filter((log) => log.host === host)),
        })),
        requestCount: countRequests(logs),
        sawIpAddress: logs.some((log) => !log.usedTor),
        accounts: unique(logs.flatMap((log) => log.accounts)),
      }
    })
    .sort(
      (a, b) =>
        b.accounts.length - a.accounts.length
        || b.requestCount - a.requestCount,
    )
}
