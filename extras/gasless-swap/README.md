# Swap USDC without ETH

The contract behind "Network fee paid in USDC" on the wallet's Swap page. The
user signs one message. Somebody else sends the transaction and is paid in USDC.

1. The wallet asks Brave's swap server (Gate3) for a quote. The answer has an
   order: what is sold, the least that is bought, who receives it, both fees and
   a deadline.
2. [`gasless_swap.cc`](../../components/brave_wallet/browser/gasless_swap.cc)
   refuses the order unless it says exactly what the user asked for and saw. The
   signing hash is computed from those checked values and never taken from the
   server.
3. The user signs an ERC-3009 authorization of USDC. Its nonce is the hash of
   the order, so one signature covers the payment and everything in the order.
   No approval is needed before.
4. A relayer sends the transaction.
   [`GaslessSwap.sol`](contracts/src/GaslessSwap.sol) takes the USDC, pays the
   relayer and the swap fee out of it, swaps the rest on Uniswap v3 and hands
   the result to the receiver. If one step fails, all of them are undone.

The relayer can refuse or delay an order. It can't change one, use it twice or
use it after the deadline.

The wallet only signs for one contract address. That address is derived from the
code (CREATE2), so no other code can ever be there. `testAddressInWallet` checks
that it belongs to this source.

## Status

The contract isn't deployed on Ethereum and isn't audited, and Gate3 has no
relayer yet. It needs one more provider in its quotes and
`POST /api/swap/v1/gasless/submit`, which takes the signed order. Without them
the wallet shows the usual routes.

## Test

The tests use the real USDC contract and the real pools on a copy of Ethereum:

```sh
cd contracts
ETH_RPC_URL=<an Ethereum node> forge test
```
