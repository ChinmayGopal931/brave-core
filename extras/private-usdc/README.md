# Private USDC

The library behind the wallet's "Private balance" page. It keeps a USDC balance
in [Privacy Pools](https://docs.privacypools.com) and pays from it without a
public link to the accounts that filled it.

**Experimental, not audited. Don't use it with money that you can't lose.**

- **Shield:** a public account deposits USDC. 0xbow, the company behind the
  pool, looks at each deposit before it can be spent in private.
- **Pay:** the library makes a zero-knowledge proof that the money comes from an
  approved deposit, without saying which one. A relayer sends the transaction
  and takes its fee in USDC, so the receiver needs no ETH.
- **Take back** the remaining USDC in public from the account that made the
  deposit. This needs a working Ethereum node and ETH for gas. It also works
  when the approval server is down.
- **Recover:** the secrets come from the recovery phrase, in the same way as in
  Kohaku, the wallet toolkit of the Ethereum Foundation
  (`@kohaku-eth/privacy-pools`).

The library never opens a connection, reads a file or starts a thread. It tells
the wallet which requests it needs and the wallet sends them, through Tor if
that is on.

The wallet checks deposits and approvals separately. It can rebuild the deposit
tree from Ethereum events after a fresh unlock. When its root matches the pool
contract, `depositsMatchChain` allows a public exit. Private payments also need
the approval list to match the on-chain root. Until `listsMatchChain` is true,
the wallet hides both the ready and waiting totals.

[`shield.h`](include/shield.h) describes the C interface. The code behind it is
in `src`:

| Module                 | What it does                                       |
| ---------------------- | -------------------------------------------------- |
| `wallet/`              | Sync, balance, deposit, quote and payment          |
| `pool.rs`, `note.rs`   | What a sync finds out and what of it is the user's |
| `keys.rs`              | The secrets of each deposit and of each payment    |
| `tree.rs`              | The Merkle trees of all and of approved deposits   |
| `prove/`               | The Groth16 proof with the circuit files of 0xbow  |
| `abi.rs`, `request.rs` | Contract calls and HTTP requests                   |
| `ffi.rs`               | The C interface                                    |

## Build and use it

The library isn't part of the browser: it needs a review first, and the files of
the circuit are built with circomlib, which is GPL-3.0. Development builds of
the browser (`enable_brave_wallet_private_balance`) can load it from a folder.
Rebuild the library to enable recovery during an approval server outage. Older
libraries only report whether both lists match. The build script needs Rust.

```sh
python3 build.py ~/shield
```

Then start the browser with `--wallet-shield-library-dir=$HOME/shield`. A
`config.json` in the folder can replace the servers or the pool, see
`shield_new` in `shield.h`.

### With test money

The same contracts are on Sepolia. This `config.json` uses them:

```json
{ "chainId": 11155111 }
```

1. Get ETH for Sepolia from a faucet, and at least 10 USDC from
   [Circle's](https://faucet.circle.com).
2. Add the token `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` on Sepolia to the
   wallet, with 6 decimals.
3. If the balance can't load, set another node for Sepolia in the wallet's
   settings. Each request asks for the events of 2,000 blocks.

A `startBlock` in `config.json` makes the first sync faster, but the node must
know the state of that block, and older deposits stay hidden.

## Test

```sh
cargo test --release
SHIELD_LIBRARY_DIR=~/shield cargo test --release -- --ignored
```

The first command compares the secrets with those of Kohaku and the Merkle tree
with roots of the real contract, and runs the wallet against a pretend pool. The
second one makes real proofs with the files of `build.py`.

## Limits

- The proofs use the curve BN254. In December 2026 the Ethereum Foundation
  [said](https://blog.ethereum.org/2026/12/06/bn254-security-warning) that it
  "should now be treated as insecure". Whoever breaks it can make false proofs
  and take money that others put into the pool.
- 0xbow decides which deposits are approved. The depositor can take back one
  that isn't, but in public and without the pool's fee.
- One payment can be at most as large as what is left of the largest approved
  deposit.
- The amounts and times of deposits and payments are public. Unusual ones can be
  matched.
- The relayer sees the receiver and the amount, and can refuse a payment.
