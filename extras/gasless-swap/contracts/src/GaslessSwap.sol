// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.
// SPDX-License-Identifier: MPL-2.0
pragma solidity 0.8.30;

interface IERC20 {
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

interface IUSDC is IERC20 {
    function receiveWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce,
        bytes calldata signature
    ) external;
}

interface IWETH is IERC20 {
    function withdraw(uint256 amount) external;
}

interface ISwapRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut);
}

/// Swaps USDC for a user who has no ETH to pay the network fee.
///
/// The user signs one ERC-3009 authorization and sends nothing. The nonce of the
/// authorization is the hash of the order. So the signature also covers what the
/// user gets at least, who receives it and which fees are taken, and whoever
/// sends the transaction can't change any of that.
contract GaslessSwap {
    struct Order {
        address user;
        uint256 sellAmount;
        // Zero for ETH.
        address buyToken;
        uint256 minBuyAmount;
        address recipient;
        // Both in USDC. The first one goes to whoever sends the transaction.
        uint256 networkFee;
        uint256 swapFee;
        uint256 deadline;
        bytes32 salt;
    }

    event Swapped(address indexed user, bytes32 indexed orderHash, address buyToken, uint256 buyAmount);

    error EthTransferFailed();

    IUSDC public immutable usdc;
    IWETH public immutable weth;
    ISwapRouter public immutable router;
    address public immutable swapFeeRecipient;

    constructor(IUSDC usdc_, IWETH weth_, ISwapRouter router_, address swapFeeRecipient_) {
        usdc = usdc_;
        weth = weth_;
        router = router_;
        swapFeeRecipient = swapFeeRecipient_;
        usdc_.approve(address(router_), type(uint256).max);
    }

    /// `poolFee` picks the Uniswap pool. It isn't part of the order because
    /// `minBuyAmount` protects the user whichever pool is used.
    function swap(Order calldata order, uint24 poolFee, bytes calldata signature)
        external
        returns (uint256 buyAmount)
    {
        bytes32 orderHash = keccak256(abi.encode(order));
        usdc.receiveWithAuthorization(
            order.user, address(this), order.sellAmount, 0, order.deadline, orderHash, signature
        );
        usdc.transfer(msg.sender, order.networkFee);
        usdc.transfer(swapFeeRecipient, order.swapFee);

        bool buysEth = order.buyToken == address(0);
        buyAmount = router.exactInputSingle(
            ISwapRouter.ExactInputSingleParams({
                tokenIn: address(usdc),
                tokenOut: buysEth ? address(weth) : order.buyToken,
                fee: poolFee,
                recipient: buysEth ? address(this) : order.recipient,
                amountIn: order.sellAmount - order.networkFee - order.swapFee,
                amountOutMinimum: order.minBuyAmount,
                sqrtPriceLimitX96: 0
            })
        );
        if (buysEth) {
            weth.withdraw(buyAmount);
            (bool success,) = order.recipient.call{value: buyAmount}("");
            if (!success) revert EthTransferFailed();
        }
        emit Swapped(order.user, orderHash, order.buyToken, buyAmount);
    }

    receive() external payable {}
}
