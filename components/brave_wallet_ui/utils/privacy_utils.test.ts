// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// types
import { BraveWallet } from '../constants/types'

// utils
import { groupServersByOperator } from './privacy_utils'

const makeLog = (
  log: Partial<BraveWallet.WalletServerLog>,
): BraveWallet.WalletServerLog => ({
  host: 'ethereum-mainnet.wallet.brave.com',
  usedTor: false,
  requestCount: 1,
  lastRequestTime: { msec: 0 },
  accounts: [],
  ...log,
})

describe('groupServersByOperator', () => {
  it('merges the servers of a company', () => {
    expect(
      groupServersByOperator([
        makeLog({ requestCount: 2, accounts: ['1', '2'], usedTor: true }),
        makeLog({
          host: 'base-mainnet.wallet.brave.com',
          requestCount: 3,
          accounts: ['2', '3'],
          usedTor: true,
        }),
      ]),
    ).toEqual([
      {
        domain: 'brave.com',
        name: 'Brave',
        servers: [
          { host: 'ethereum-mainnet.wallet.brave.com', requestCount: 2 },
          { host: 'base-mainnet.wallet.brave.com', requestCount: 3 },
        ],
        requestCount: 5,
        sawIpAddress: false,
        accounts: ['1', '2', '3'],
      },
    ])
  })

  it('keeps servers apart that can belong to different companies', () => {
    expect(
      groupServersByOperator([
        makeLog({ host: 'rpc.example.co.uk' }),
        makeLog({ host: 'rpc.example2.co.uk' }),
        makeLog({ host: 'notbrave.com' }),
        makeLog({ host: '192.0.2.1' }),
      ]).map((operator) => operator.name),
    ).toEqual([
      'rpc.example.co.uk',
      'rpc.example2.co.uk',
      'notbrave.com',
      '192.0.2.1',
    ])
  })

  it('remembers a direct request from before Tor was turned on', () => {
    const [brave] = groupServersByOperator([
      makeLog({ usedTor: false }),
      makeLog({ usedTor: true }),
    ])
    expect(brave.sawIpAddress).toBe(true)
    expect(brave.servers).toEqual([
      { host: 'ethereum-mainnet.wallet.brave.com', requestCount: 2 },
    ])
  })

  it('puts the server that knows most accounts first', () => {
    expect(
      groupServersByOperator([
        makeLog({ host: 'images.example.org', requestCount: 9 }),
        makeLog({ host: 'prices.example.org', requestCount: 10 }),
        makeLog({ host: 'rpc.example.org', accounts: ['1'] }),
      ]).map((operator) => operator.name),
    ).toEqual(['rpc.example.org', 'prices.example.org', 'images.example.org'])
  })
})
