# Private Zcash lookups

After you send ZEC, a wallet keeps asking a server if the transaction is mined.
That tells the server which transaction is yours. This library asks in a way
that the server can answer without being able to read the question (private
information retrieval, PIR).

**Experimental, not audited.**

- The protocol, the client and the server are
  [Valar Group's](https://crates.io/crates/zakura-pir-client). This crate only
  connects the client to the wallet.
- The library never opens a connection. It tells the wallet which request to
  send, and the wallet sends it, through Tor if that is on. PIR hides the
  question and Tor hides who asks.
- The wallet's own Zcash server has to confirm the block that an answer is based
  on. Otherwise the PIR server could answer for a chain of its own.
- If the PIR server can't be used, the wallet tries again later. It never asks
  in public instead.

## Limits

- The server knows the last 4,096 blocks, about 28 hours. The wallet asks in
  public about an older transaction, for example if it wasn't open for a week.
- Only the main network, and only the question if a transaction is mined. The
  wallet still asks for the balance of a transparent address in public.
- The server that takes the transaction in the first place sees it.

## Use it

```sh
cargo build --release
```

Then start the browser with
`--wallet-zcash-pir-library-dir=$PWD/target/release`.
[`zcash_pir.h`](include/zcash_pir.h) describes the C interface.

## Test

```sh
cargo test
ZCASH_PIR_TXID=... ZCASH_PIR_HEIGHT=... cargo test -- --ignored
```

The second command asks the public server about a real transaction. Take one of
the last day from a block explorer.
