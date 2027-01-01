# Brave Wallet with 14 new features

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
    <td width="50%"><b>Swap without ETH</b><br>One signature. The network fee is paid in USDC.<br><br><img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/add0e19dbcffa0aea8e13bc4ec9edd99822d5167/swap-without-eth.gif" alt="100 USDC become ETH in an account that has no ETH"></td>
    <td width="50%"><b>Private USDC</b><br>They get the money, but not the account it came from.<br><br><img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/add0e19dbcffa0aea8e13bc4ec9edd99822d5167/private-usdc-send.gif" alt="40 USDC are sent from the private balance"></td>
  </tr>
  <tr>
    <td><b>Approvals</b><br>See who may take your tokens. Take it back.<br><br><img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/add0e19dbcffa0aea8e13bc4ec9edd99822d5167/revoke-approval.gif" alt="An approval of 300 DAI is revoked"></td>
    <td><b>Tor</b><br>One switch hides your IP address from the servers that the wallet asks.<br><br><img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/add0e19dbcffa0aea8e13bc4ec9edd99822d5167/tor.gif" alt="Tor is turned on and every account gets another IP address"></td>
  </tr>
</table>

The money in the clips is pretend. They run on a private copy of Ethereum
mainnet.

## What's new

| Feature                                           | What you get                                                                                         | Who asked for it                                                                                                                              |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| [Swap without ETH](#swap-without-eth)             | Money that was stuck without ETH moves again                                                         | [#47028](https://github.com/brave/brave-browser/issues/47028), [forum](https://community.brave.app/t/351367)                                  |
| [Preview](#what-changes-in-your-wallet)           | What you lose and what you get, before you sign                                                      | [#62671](https://github.com/brave/brave-browser/issues/62671)                                                                                 |
| [Private USDC](#private-usdc)                     | A balance to pay from without a public link to your accounts                                         |                                                                                                                                               |
| [Stealth receive](#stealth-receive)               | Share one ID and get a different Ethereum address for each payment                                   |                                                                                                                                               |
| [Earn privately](#earn-privately)                 | Interest on a separate account funded from your private balance                                      |                                                                                                                                               |
| [Tor](#tor)                                       | Servers see an address of the Tor network instead of yours. Lockdown mode blocks what can't use Tor  |                                                                                                                                               |
| [Privacy page](#privacy-page)                     | Which server got which of your addresses                                                             |                                                                                                                                               |
| [Approvals](#approvals)                           | Apps that may take your tokens, on Ethereum networks and Solana, with a "Revoke" button              | [#26361](https://github.com/brave/brave-browser/issues/26361), open since 2022                                                                |
| [Warnings](#warnings-before-you-sign)             | New websites, copied names, contracts from yesterday, addresses that only look like known ones       |                                                                                                                                               |
| [Touch ID](#touch-id)                             | Unlock with your finger instead of the password                                                      | [#26360](https://github.com/brave/brave-browser/issues/26360), open since 2022                                                                |
| [Earn](#earn)                                     | Staking and savings for ETH, SOL, USDC, USDT, DAI and USDS                                           | [#43216](https://github.com/brave/brave-browser/issues/43216), [forum](https://community.brave.app/t/staking-sol-held-in-brave-wallet/454680) |
| [Stocks](#stocks)                                 | Tokenized shares, bought with USDC                                                                   | [#52302](https://github.com/brave/brave-browser/issues/52302)                                                                                 |
| [Zcash](#zcash)                                   | Received payments with their memo, a faster sync, new addresses and private checks of sent payments  |                                                                                                                                               |
| [Everything in the dropdown](#the-dropdown-stays) | Swap, send and deposit without a new tab                                                             |                                                                                                                                               |

And [six bug fixes](#fixes), three of them sent to Brave.

## Swap without ETH

You have USDC but no ETH, so you can't pay a network fee and the money is stuck.
[This forum thread](https://community.brave.app/t/351367) about it has 71 posts.

- You sign one message. A relayer sends the transaction and takes its cost out
  of the USDC. You need no ETH and no approval.
- This option is for USDC swaps on Ethereum mainnet. If I close the popup,
  Swap can pick up the status check using the route ID and, when available,
  the transaction hash. If the reply gets lost before the hash arrives,
  recovery depends on the relayer finding the order by route ID.
- The signature covers the whole order: amounts, both fees, receiver and
  deadline. [`gasless_swap.cc`](components/brave_wallet/browser/gasless_swap.cc)
  compares each value with what you asked for and saw, and computes the hash
  itself. A server that changes something gets no signature.
- Brave's swap fee is part of the order. The wallet checks the minimum you
  receive using whole basis points. For example, 0.55% is exactly 55 basis
  points. Only a fraction of a basis point rounds up.
- **Still missing:** Gate3, Brave's swap server, has no relayer yet, and
  [the contract](extras/gasless-swap) is neither deployed nor audited. In the
  clip both run on a private copy of Ethereum.

## What changes in your wallet

<img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/add0e19dbcffa0aea8e13bc4ec9edd99822d5167/preview.png" width="45%" alt="The confirmation says: minus 0.1 ETH, plus 163.746 USDC, difference in value minus 95 cents">

Before you sign, the wallet picks a recent block and uses it for the nonce
check and both passes of the transaction preview.

- The wallet sends the simulation request to its usual Ethereum node with
  `eth_simulateV1`. The node sees the transaction before you sign it.
- It shows when a call would fail and when an app gets access to your tokens,
  also through Permit2.
  For trades with prices for every asset, it warns about a loss of 10% or more.
- The preview runs earlier pending transactions first, in nonce order. It
  includes only transactions this wallet submitted from the same account on
  the same network. A pending approval might let a deposit go through. An
  earlier payment might leave too little to spend.
- If a nonce is missing from the sequence, two transactions compete for it, a
  required balance or allowance read fails, or a call changes more than 50
  assets, the preview says it is unavailable.
- **Credit:** the engine is onyb's
  [open pull request for Brave](https://github.com/brave/brave-core/pull/42833).
  New here are the box, the warnings, the transactions that wait and the full
  page. The idea of running those first, and the limits for a bad trade, come
  from [Rabby](https://github.com/rabbyHub/Rabby).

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
- If the approval server is down, the wallet can still recover deposits from
  Ethereum events and check them against the pool contract. Until it can verify
  approval, private payments are paused. The original account can take back
  the remaining USDC in public. It needs ETH for gas and the pool keeps its fee.
- An incomplete page of USDC pool events stops the refresh. The wallet keeps
  the last good balance and retries from there on the next refresh.
- For Private USDC and Earn deposits, the wallet checks the allowance again
  after an earlier spend confirms. It can count an unconfirmed approval only
  when both nonces are known and the approval is the only pending transaction
  ahead of the deposit, with the immediately preceding nonce.
- Locking the wallet makes it forget the key, the balance and a payment that
  isn't sent yet.
- The secrets come from the recovery phrase, in the same way as in Kohaku, the
  wallet toolkit of the Ethereum Foundation. Both number the deposits of all
  tokens together. The wallet only knows the pools of December 31, 2026. After
  a deposit in a newer one, it can miss later deposits.
- **Not for real money yet:** it isn't audited, and the proofs use the curve
  BN254, which
  [should be treated as insecure](https://blog.ethereum.org/2026/12/06/bn254-security-warning)
  since December 2026. So it only runs in development builds that get the
  library from a folder. You can try it with
  [test money on Sepolia](extras/private-usdc#with-test-money).
- **Slow at first:** after each unlock it reads the whole history of the pools,
  about 2,300 requests.

## Stealth receive

In a [desktop test profile](extras/stealth#build-and-use-it), open
**Receive → Stealth ID** on Ethereum or its test network Sepolia. Share the same
ID twice and a compatible sender generates two different addresses. Each has its
own key. Brave checks the public announcements locally, adds matching accounts
to the portfolio and leaves the account selected for websites alone.

- The [sender and receiver](extras/stealth) use the Ethereum Foundation's
  [Kohaku scheme 3 library](https://github.com/ethereum/kohaku-rs/tree/6d07da3b1d07fa739ddf370652e597b0c77110ee/crates/stealth).
  The sender needs scheme 3 support. Use the ordinary address for other senders.
- Opening the tab checks the latest 5,000 blocks. Check earlier ranges or enter
  an announcement block to recover old payments after restoring the wallet. An
  announcement can arrive before the money does.
- Amounts remain public. Combining funds or topping up several addresses from
  the same account can link them. Each address needs its own gas to spend.

## Earn privately

<img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/add0e19dbcffa0aea8e13bc4ec9edd99822d5167/private-earn.gif" width="60%" alt="A new account is paid from the private balance, swaps USDC for ETH and deposits with Aave">

1. The wallet makes a new account from your recovery phrase.
2. Your private balance pays it. Others see USDC arrive, but not from whom.
3. The account swaps a little USDC for ETH without owning any, see
   [above](#swap-without-eth). ETH from another account would give it away.
4. Open Earn from that account to deposit the rest with Aave. If its balance
   is unavailable, the page waits for it and keeps other accounts out of the
   deposit and withdrawal forms.

The account's transactions are public. Unusual amounts or steps that follow
each other quickly may reveal the connection. The page warns you if Tor is off.
Private Earn also shares the limits of Private USDC and swaps without ETH.

## Tor

- One place carries the requests of the wallet and the pictures of tokens and
  NFTs:
  [`wallet_url_loader_factory.cc`](browser/brave_wallet/wallet_url_loader_factory.cc).
  With Tor on, a request goes through Tor or fails. It never falls back to your
  own connection. Only a node on your own computer is asked directly.
- While Tor connects, a request waits for up to a minute. If you turn Tor off,
  the waiting requests go out directly.
- A request with the address of one account uses a circuit of that account, and
  each transaction has its own. So the IP address doesn't show which other
  accounts are yours. A request about several accounts still does, such as the
  one that looks up all pending Solana transactions.
- It's off at first, and there on computers only, as Tor in Brave is.
- Three things still connect without Tor: the page of the Trezor company for its
  devices, the balance of an account that is connected to Brave Rewards, and the
  updates of the token lists that Brave ships.
- **Lockdown mode** blocks the first two and keeps Tor on. Block explorers and
  the sellers behind "Buy" open in a private window with Tor, or not at all if
  Tor is turned off in the browser. Websites that you visit still see your IP
  address, so a request to connect says so.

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
- On Solana the wallet checks the delegate again before preparing the revoke.
  The transaction removes whoever holds the delegation when it runs, so a
  change after that check can still affect the result.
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
- The prompt opens by itself when you open the wallet, but not when a website
  does.

## Earn

<img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/add0e19dbcffa0aea8e13bc4ec9edd99822d5167/earn.gif" width="60%" alt="100 USDC are deposited with Aave on the Earn page">

- Six coins, and one place for each: Lido, Aave, Sky and Solana's own staking.
  On 30 December 2026 they passed the five rules that the page shows: two years
  with deposits, a billion dollars, the full amount back in about 30 days
  without needing a buyer, no code change without a public vote and a day of
  notice, and no code that can block a single person.
- The Ethereum rates come from the contracts. For SOL, the wallet shows the
  validator's commission. Voting activity alone doesn't tell us the yield.
- A deposit asks for permission for the exact amount, never for more.
- Solana validators need at least four completed epochs, commission of 5% or
  less and at most a million SOL in active stake. The wallet picks at random
  among those with at least 95% of the median vote credits in the last epoch.
- Brave takes nothing. Deposits go straight to the contracts. DAI goes to Sky
  through a contract of Spark that changes it to USDS.
- Opening a position keeps the deposit or withdrawal tied to that account,
  even if balances change while the form is open.

## Stocks

- Tokenized shares of xStocks and Ondo, by company, with their price.
- "Buy" opens the wallet's swap page with USDC filled in.
- Issuers don't sell to people in some countries, such as the US. The page
  doesn't check that; a real release has to.

## Zcash

<img src="https://raw.githubusercontent.com/ChinmayGopal931/brave-core/add0e19dbcffa0aea8e13bc4ec9edd99822d5167/zcash-sync.gif" width="60%" alt="A bar shows the progress while a Zcash account syncs">

- A bar shows sync progress. Pause applies to that account until I start
  sync again or lock the wallet. Closing the popup keeps it paused.
- Blocks come in groups of 100 instead of 10. A sync of 7,300 blocks took 30
  seconds instead of 77 (average of three runs each).
- With [private status checks](extras/zcash-pir) enabled, the wallet checks
  recent mainnet payments without sending their IDs to the lookup server.
  A failed check retries privately while the payment is in the 4,000-block
  window. Outside that window, or without the library, the wallet checks by
  transaction ID. Activity shows delayed checks and use of the ID.
- Activity lists the shielded payments you received. "Show memo" loads the memo
  of one from your Zcash server. The server can then link that payment to you,
  so the wallet never does it without your click. Payments from a sync before
  this update appear after "Reset account birthday" in the account's menu and a
  new sync.
- For shielded accounts, Deposit and Copy wait for a shielded address. If
  creating a new one fails, Deposit labels the previous address and offers
  another try. Older addresses still work.

## The dropdown stays

Swap, send, bridge and deposit used to open a new tab. Now they stay in the
dropdown, and so do the new pages. You can copy an address from the account list
without opening the account. "Swap" in the market list fills in the coin, found
by its exact ID and not by a symbol that a fake can copy.

## Fixes

| What was wrong                                                                   | Where                                                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| A payment disappeared when another account had used the same number (nonce)      | [sent to Brave](https://github.com/brave/brave-core/pull/43036)                      |
| Zcash accounts more than about two days behind never synced by themselves        | [sent to Brave](https://github.com/brave/brave-core/pull/43038)                      |
| A Zcash payment could fail when a sync ran at the same time                      | [sent to Brave](https://github.com/brave/brave-core/pull/43041)                      |
| About 1 in 85 Ethereum payments was refused: a signature that starts with a zero | [reported to Brave](https://github.com/brave/brave-browser/issues/63282), fixed here |
| The swap page froze on test networks                                             | [reported to Brave](https://github.com/brave/brave-browser/issues/63283), fixed here |
| Buy, Send, Swap and Bridge were hidden when the coins had no price               | fixed here                                                                           |

## How it's built

```mermaid
flowchart LR
  pages["Pages<br>TypeScript, React"] -- Mojo --> core["Wallet<br>C++: keys, orders, signatures"]
  pages -- Mojo --> shield["Private balance<br>C++ and a Rust library"]
  core --> stealth["Stealth addresses<br>Kohaku in Rust"]
  core --> factory["WalletURLLoaderFactory<br>every request"]
  shield --> factory
  factory -- Tor on --> tor["Tor<br>one circuit for each account"]
  factory -- Tor off --> servers["Nodes and servers"]
  tor --> servers
```

- **The full change** touches 606 files, including 360 new ones. It adds about
  7,800 lines of C++, 15,200 of TypeScript, 2,900 of Rust and 116 of Solidity,
  plus about 22,000 lines of tests, fixtures and mocks.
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
- **Tests** for the first 13 features included 2,436 C++ tests and 1,689 UI tests.
  All 30 [Private USDC](extras/private-usdc) tests passed, including the two
  that need local proving files. Separate suites cover the swap contract and
  the private Zcash lookup. The live Zcash test needs a public server.
- **Stealth receive** has separate Rust, keyring and UI tests. On a local
  Ethereum chain, the sender paid two different addresses for one ID. The
  receiver recovered both keys and signed a transfer from each account.
  The browser tests below predate this feature.
- **Mutation testing** covered the first 11 features. I broke that code in
  about 1,400 small ways, one at a time, and ran the tests after each change.
  The tests caught almost nine out of ten changes. I reviewed the rest one by one.
- **Browser tests** used scripts to click through the wallet on a private copy of
  Ethereum mainnet. They can't press a finger on Touch ID, and the private Zcash
  question was only tried against the real servers from a test, not in the
  browser.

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
- [Build the Kohaku library](extras/stealth#build-and-use-it) to enable stealth
  receive in a desktop test profile.
- Prices and swap quotes come from Brave's servers. They want a key that only
  Brave's own builds have, so your build shows none.
- The same is true for Zcash. Start the browser with
  `--zcash-mainnet-rpc-url=https://zec.rocks:443` to use a public server.

## What isn't finished

- Swaps without ETH need a relayer in Gate3, and the contract needs an audit.
- The private balance should wait until Privacy Pools moves away from BN254.
- Stealth receive uses a draft scheme. The companion prepares unsigned
  transactions and the receiver scans on demand. This integration needs review
  before it handles real funds.
- Stocks need a location check.
- It's built and tested on macOS. The Android and iOS apps haven't been built
  with it.

This is my own project and not a product of Brave Software.
