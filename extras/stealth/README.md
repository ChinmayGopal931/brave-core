# Stealth receive on Ethereum

Share one wallet ID. For each new payment, the sender generates a fresh Ethereum
address. The recipient can use each account separately in Brave. The ID is
reusable. Sharing it with multiple people lets them recognize the same
recipient.

**Experimental and unaudited. Use a disposable wallet and test funds.** It works
with the [ERC-5564 announcer](https://eips.ethereum.org/EIPS/eip-5564) on
Ethereum mainnet (chain ID 1) and Sepolia (chain ID 11155111). Test on Sepolia
or on an isolated local fork of mainnet. Check that both the test profile and
the sender use the RPC endpoint of that network.

## Build and use it

From the `brave` directory, build the library and the sender together.

```sh
cd extras/stealth
cargo build --locked --release
cargo test --locked
```

Start a desktop build containing these wallet changes. From the same directory
pass `--wallet-stealth-library-dir="$PWD/target/release"` to the browser. Use an
absolute path to your own trusted build. This library receives key material.
With the switch omitted, the option stays hidden.

1. Unlock the test wallet. Choose ETH on Sepolia or mainnet and open **Receive →
   Stealth ID**.
2. Share the QR code or use **Copy stealth ID**. The ID starts with `st:sep:0x`
   on Sepolia and `st:eth:0x` on mainnet, followed by 2,500 hex digits. Never
   share a phrase or private key.
3. Open the tab again or press **Check recent payments** after the sender
   confirms the announcement. Look in the portfolio for accounts named
   **Stealth** followed by the last six characters of the address. Verify the
   balance separately. Anyone with the ID can announce an empty account.

## Prepare a payment

Both sides use the same pinned
[Kohaku Rust SDK](https://github.com/ethereum/kohaku-rs/tree/6d07da3b1d07fa739ddf370652e597b0c77110ee/crates/stealth)
for draft ERC-8441 scheme 3. The
[third-party Kohaku CLI](https://github.com/kassandraoftroy/kohaku-cli/blob/f5acc2be48ac21ca3720903477e706c32c57770b/src/lib/stealth/keys.ts)
uses a different key format. Brave's ordinary Send form cannot interpret a
stealth ID. This prototype exchanges IDs directly without a name registry.

Put just the recipient's public ID in a text file. Run the companion once per
new payment and keep its output until the payment settles.

```sh
./target/release/prepare < /path/to/stealth-id.txt > payment.json
```

The companion works offline and produces unsigned transaction data. It never
asks for a signing key. Use a local test signer for both steps.

1. Submit `announceFirst` with zero ETH. Check its chain ID and the announcer
   address `0x55649E01B5Df198D18D95b5cc5051630cfD45564`. Save the transaction
   hash and wait for a successful receipt. Share its block number with the
   recipient for easier recovery.
2. Pay the exact `payAfterConfirmation` address from the same file. For a token
   transfer use that address as the token recipient. Never send funds to the ID
   or the announcer contract. Save the payment hash and verify its receipt.

If either step times out, check its receipt before retrying. If the announcement
succeeded and funding failed, retry funding the same destination. A new run
generates a new destination. An announcement alone does not transfer money.

## Discovery and recovery

The wallet derives the ID from its Ethereum keyring at
`m/44'/60'/0'/0/5564'/3'`. This path is specific to this integration. The ID
belongs to the wallet across its Ethereum accounts. Changing the selected
account leaves the ID unchanged.

Opening the tab checks the latest 5,000 blocks. **Check earlier payments** steps
back another 5,000 blocks or ends the search window at the announcement block
you enter. Searches stop at the announcer's first block, 20,042,207 on mainnet
and 5,486,597 on Sepolia. There is no background scan. Each request accepts up
to 1,024 logs, 4 MiB of serialized logs and 32 distinct matches. A failed scan
is inconclusive. Check that the RPC provider supports the requested history and
try a different ending block.

Brave requests public logs for the shared contract and scheme, then checks them
locally. For each match it verifies that the derived key controls the announced
address and saves it as an encrypted imported account. A rescan skips
duplicates. The selected account and website permissions stay unchanged.

After restoring the recovery phrase in a compatible build, scan the original
announcement blocks again. Recovery needs the public announcements in addition
to the phrase. Keep the block numbers and transaction hashes. A missing or
reorganized announcement can prevent discovery of a funded address.

No dedicated server is required. The RPC provider can still see ordinary account
balance lookups. Transfers and amounts are public. Each account needs ETH for
gas to spend. Funding several accounts from one address or combining their
balances can link them. Brave does not sweep them automatically.

## Native integration tests

Pass the library directory to a wallet test binary built from this checkout. The
restore test uses a public test mnemonic and the synthetic announcement in
[tests/announcement.json](tests/announcement.json).

```sh
/path/to/wallet_tests --gtest_filter='KeyringServiceUnitTest.Stealth*' \
  --wallet-stealth-library-dir="$PWD/target/release"
```
