# Brave Wallet with 11 new features

Swap without owning ETH. Pay from a private balance. Hide your IP address behind
Tor. See who may take your tokens, and stop them. All of it is built into Brave
itself, on top of [brave-core](https://github.com/brave/brave-core) 1.104.35:
C++ for keys, signing and network, Rust for proofs, TypeScript for the pages,
and one Solidity contract.

**[All changes as one pull request](https://github.com/ChinmayGopal931/brave-core/pull/1)**
·
**[One commit for each feature](https://github.com/ChinmayGopal931/brave-core/pull/1/commits)**
· [Brave's own README](https://github.com/brave/brave-core#readme)

<table>
  <tr>
    <td width="50%"><b>Swap without ETH</b><br>One signature. The network fee is paid in USDC.<br><br><img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/f03ba5b03cfd728e6fc855035f26d011aa3578b9/swap-without-eth.gif" alt="100 USDC become ETH in an account that has no ETH"></td>
    <td width="50%"><b>Private USDC</b><br>They get the money, but not the account it came from.<br><br><img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/f03ba5b03cfd728e6fc855035f26d011aa3578b9/private-usdc-send.gif" alt="40 USDC are sent from the private balance"></td>
  </tr>
  <tr>
    <td><b>Approvals</b><br>See who may take your tokens. Take it back.<br><br><img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/f03ba5b03cfd728e6fc855035f26d011aa3578b9/revoke-approval.gif" alt="An approval of 300 DAI is revoked"></td>
    <td><b>Tor</b><br>One switch hides your IP address from the servers that the wallet asks.<br><br><img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/f03ba5b03cfd728e6fc855035f26d011aa3578b9/tor.gif" alt="Tor is turned on and every account gets another IP address"></td>
  </tr>
</table>

The money in the clips is pretend. They run on a private copy of Ethereum
mainnet.

## What's new

| Feature                                           | What you get                                                                                   | Who asked for it                                                                                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [Swap without ETH](#swap-without-eth)             | Money that was stuck without ETH moves again                                                   | [#47028](https://github.com/brave/brave-browser/issues/47028), [forum](https://community.brave.app/t/351367)                                  |
| [Private USDC](#private-usdc)                     | A balance to pay from without a public link to your accounts                                   |                                                                                                                                               |
| [Tor](#tor)                                       | Servers see an address of the Tor network instead of yours                                     |                                                                                                                                               |
| [Privacy page](#privacy-page)                     | Which server got which of your addresses                                                       |                                                                                                                                               |
| [Approvals](#approvals)                           | Apps that may take your tokens, on Ethereum networks and Solana, with a "Revoke" button        | [#26361](https://github.com/brave/brave-browser/issues/26361), open since 2022                                                                |
| [Warnings](#warnings-before-you-sign)             | New websites, copied names, contracts from yesterday, addresses that only look like known ones |                                                                                                                                               |
| [Touch ID](#touch-id)                             | Unlock with your finger instead of the password                                                | [#26360](https://github.com/brave/brave-browser/issues/26360), open since 2022                                                                |
| [Earn](#earn)                                     | Staking and savings for ETH, SOL, USDC, USDT, DAI and USDS                                     | [#43216](https://github.com/brave/brave-browser/issues/43216), [forum](https://community.brave.app/t/staking-sol-held-in-brave-wallet/454680) |
| [Stocks](#stocks)                                 | Tokenized shares, bought with USDC                                                             | [#52302](https://github.com/brave/brave-browser/issues/52302)                                                                                 |
| [Zcash](#zcash)                                   | A progress bar, a faster sync and a new address each time                                      |                                                                                                                                               |
| [Everything in the dropdown](#the-dropdown-stays) | Swap, send and deposit without a new tab                                                       |                                                                                                                                               |

And [five bug fixes](#fixes), three of them sent to Brave.

## Swap without ETH

You have USDC but no ETH, so you can't pay a network fee and the money is stuck.
[This forum thread](https://community.brave.app/t/351367) about it has 71 posts.

- You sign one message. A relayer sends the transaction and takes its cost out
  of the USDC. You need no ETH and no approval.
- The signature covers the whole order: amounts, both fees, receiver and
  deadline. [`gasless_swap.cc`](components/brave_wallet/browser/gasless_swap.cc)
  compares each value with what you asked for and saw, and computes the hash
  itself. A server that changes something gets no signature.
- Brave's swap fee is part of the order.
- **Still missing:** Gate3, Brave's swap server, has no relayer yet, and
  [the contract](extras/gasless-swap) is neither deployed nor audited. In the
  clip both run on a private copy of Ethereum.

## Private USDC

You move USDC into [Privacy Pools](https://docs.privacypools.com) and pay from
there. Everyone sees that somebody paid, but not from which account, unless the
amount or the time gives it away.

- [A Rust library](extras/private-usdc) finds your deposits and makes the
  zero-knowledge proof. It never opens a connection. The wallet does that for
  it, without cookies, and through Tor if that is on.
- [The C++ part](components/brave_wallet/browser/shielded_balance) is a
  component of its own. Its tests need no browser, no server and no library.
- The page warns you when a payment gives you away: to one of your own accounts,
  or with exactly the amount that you moved in.
- Locking the wallet makes it forget the key, the balance and a payment that
  isn't sent yet.
- The secrets come from the recovery phrase, in the same way as in Kohaku, the
  wallet toolkit of the Ethereum Foundation.
- **Not for real money yet:** it isn't audited, and the proofs use the curve
  BN254, which
  [should be treated as insecure](https://blog.ethereum.org/2026/12/06/bn254-security-warning)
  since December 2026. So it only runs in development builds that get the
  library from a folder.
- **Slow at first:** after each unlock it reads the whole history of the pool,
  about 2,300 requests.

## Tor

- One place carries the requests of the wallet and the pictures of tokens and
  NFTs:
  [`wallet_url_loader_factory.cc`](browser/brave_wallet/wallet_url_loader_factory.cc).
  With Tor on, a request goes through Tor or fails. It never falls back to your
  own connection. Only a node on your own computer is asked directly.
- A request about one account gets a circuit of its own. So the IP address
  doesn't show which other accounts are yours. A request that names several
  accounts still does.
- It's off at first, and there on computers only, as Tor in Brave is.
- Three things still connect without Tor: the page of the Trezor company for its
  devices, the balance of an account that is connected to Brave Rewards, and the
  updates of the token lists that Brave ships.

## Privacy page

- It lists the servers that heard from your wallet since the browser started,
  and which of your accounts they were asked about.
- "Show IP address" shows what those servers see. With Tor on, there is one
  address for each account.
- The list is only kept in memory.

## Approvals

An app that may take your tokens can do so until you take the permission back,
even years later.

- One list for Ethereum, other EVM networks and Solana, sorted by contract or by
  asset, with the amount that could be taken right now.
- Accounts that act through a contract (EIP-7702) have their own tab.
- "Revoke" and "Revoke all" use the wallet's normal confirmation. Before that,
  the wallet asks the contract if the approval is still there. Without an answer
  there's nothing to sign.
- The page names every network that it couldn't search completely. Then it calls
  the amount at risk a minimum, and there's no green check.
- NFTs aren't covered yet. Approvals that you gave in another wallet or with a
  signed message can be missing.

## Warnings before you sign

- **Websites:** a name that is almost the one of a known site, and a site that
  you never opened before.
- **Contracts:** code that is less than a day or a month old, an address without
  code, an approval without a limit, a contract that you never used.
- **Receivers:** a first payment, and an address that only starts and ends like
  one that you paid before.

The checks use what is already on your computer and the network node that the
wallet asks anyway.

## Touch ID

- The password is encrypted with a key that is made in the Mac's Secure Enclave
  and can't leave it. Using the key needs your finger.
- When a finger is added or removed on the Mac, the key stops working and the
  password is needed again.

## Earn

<img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/f03ba5b03cfd728e6fc855035f26d011aa3578b9/earn.gif" width="60%" alt="100 USDC are deposited with Aave on the Earn page">

- Six coins, and one place for each: Lido, Aave, Sky and Solana's own staking.
  On 30 December 2026 they passed the five rules that the page shows: two years
  with deposits, a billion dollars, the full amount back in about 30 days
  without needing a buyer, no code change without a public vote and a day of
  notice, and no code that can block a single person.
- Every place also says who pays you, how you get your money back and what can
  go wrong.
- The rates come from the contracts and the Solana network, not from a website.
- A deposit asks for permission for the exact amount, never for more.
- Solana's validators are picked by chance from those that keep 5% at most, pay
  about as much as the average and aren't among the largest.
- Brave takes nothing. Deposits go straight to the contracts. DAI goes to Sky
  through a contract of Spark that changes it to USDS.
- The confirmation shows what you get and what it earns, read from the
  transaction itself.

## Stocks

- Tokenized shares of xStocks and Ondo, by company, with their price.
- "Buy" opens the wallet's swap page with USDC filled in.
- Issuers don't sell to people in some countries, such as the US. The page asks;
  a real release needs a real check.

## Zcash

<img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/f03ba5b03cfd728e6fc855035f26d011aa3578b9/zcash-sync.gif" width="60%" alt="A bar shows the progress while a Zcash account syncs">

- A bar shows how far the sync is, with a button to pause it. Before, there was
  a dialog that told you to wait.
- Blocks come in groups of 100 instead of 10. A sync of 7,300 blocks took 30
  seconds instead of 77 (average of three runs each).
- "Deposit" and the copy button give out a new shielded address each time. The
  old ones keep working.

## The dropdown stays

Swap, send, bridge and deposit used to open a new tab. Now they stay in the
dropdown, and so do the new pages. You can copy an address from the account list
without opening the account.

## Fixes

| What was wrong                                                                   | Where                                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| A payment disappeared when another account had used the same number (nonce)      | [sent to Brave](https://github.com/brave/brave-core/pull/43036)                      |
| Zcash accounts more than about two days behind never synced by themselves        | [sent to Brave](https://github.com/brave/brave-core/pull/43038)                      |
| A Zcash payment could fail when a sync ran at the same time                      | [sent to Brave](https://github.com/brave/brave-core/pull/43041)                      |
| About 1 in 85 Ethereum payments was refused: a signature that starts with a zero | [reported to Brave](https://github.com/brave/brave-browser/issues/63282), fixed here |
| The swap page froze on test networks                                             | [reported to Brave](https://github.com/brave/brave-browser/issues/63283), fixed here |

## How it's built

```mermaid
flowchart LR
  pages["Pages<br>TypeScript, React"] -- Mojo --> core["Wallet<br>C++: keys, orders, signatures"]
  pages -- Mojo --> shield["Private balance<br>C++ and a Rust library"]
  core --> factory["WalletURLLoaderFactory<br>every request"]
  shield --> factory
  factory -- Tor on --> tor["Tor<br>one circuit for each account"]
  factory -- Tor off --> servers["Nodes and servers"]
  tor --> servers
```

- **Size:** about 530 files, 317 of them new. 5,600 lines of C++, 13,800 of
  TypeScript, 2,100 of Rust, 116 of Solidity, and 18,400 lines of tests.
- **Switches:** Earn, Stocks, swaps without ETH and the private balance have
  their own entries in `brave://flags`. When one is off, nothing of it is shown
  and no server is asked.
- **Interfaces:** the pages talk to the browser through four new Mojo interfaces
  in [`components/brave_wallet/common`](components/brave_wallet/common), next to
  Brave's own.
- **Servers are checked, not trusted:** swap orders are compared with what you
  saw, the list of private deposits with the contract, proof files with their
  hashes.
- **Texts** are in Brave's string files, so they can be translated.
- **Tests:** 674 new ones: 151 in C++, 489 for the pages, 25 in Rust and 9 for
  the contract. They pass, and so do the wallet's other tests, 2,389 in C++ and
  1,636 for the pages in all. To test the tests, I broke the new code in about
  1,400 small ways, one at a time. They noticed almost nine out of ten, and I
  looked at the rest one by one. Scripts also clicked through the finished
  browser on a private copy of Ethereum mainnet. They can't press a finger on
  Touch ID.

## Speed

I also looked for the reason why the wallet takes a moment to open. It's not the
C++ code: Brave starts a new process for each dropdown and translates 3 MB of
JavaScript from scratch every time. Chromium has a remedy for both, but neither
covers Brave's own pages. The official Brave 1.101.68 on an M-series Mac, with
an empty wallet, from the second opening on:

|                 | Today          | With both |
| --------------- | -------------- | --------- |
| Wallet dropdown | 0.29 to 0.31 s | 0.08 s    |
| Wallet page     | 0.29 to 0.31 s | 0.13 s    |
| Shields         | 0.12 s         | 0.05 s    |
| Rewards         | 0.12 s         | 0.04 s    |

Shields and Rewards only need the first remedy. It costs about 94 MB of memory,
so it isn't turned on here. To try it:
`--enable-features=WebUICodeCache,PreloadTopChromeWebUI:smart-preload/false`

## Try it

Build it like Brave
([macOS](https://github.com/brave/brave-browser/wiki/macOS-Development-Environment),
[Linux](https://github.com/brave/brave-browser/wiki/Linux-Development-Environment),
[Windows](https://github.com/brave/brave-browser/wiki/Windows-Development-Environment))
with the branch `wallet-showcase` of this fork, then open `brave://wallet`.

- The private balance needs
  [one more step](extras/private-usdc#build-and-use-it).
- Prices and swap quotes come from Brave's servers. They want a key that only
  Brave's own builds have, so your build shows none.
- The same is true for Zcash. Start the browser with
  `--zcash-mainnet-rpc-url=https://zec.rocks:443` to use a public server.

## What isn't finished

- Swaps without ETH need a relayer in Gate3, and the contract needs an audit.
- The private balance should wait until Privacy Pools moves away from BN254. It
  also has no button yet to take back a deposit that the pool doesn't approve.
- Stocks need a location check.
- It's built and tested on macOS. The iOS files are only checked for types.

This is my own project and not a product of Brave Software.
