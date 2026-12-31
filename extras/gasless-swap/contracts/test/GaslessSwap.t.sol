// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.
// SPDX-License-Identifier: MPL-2.0
pragma solidity 0.8.30;

import {GaslessSwap, ISwapRouter, IUSDC, IWETH} from "../src/GaslessSwap.sol";

interface Vm {
    function addr(uint256 key) external returns (address);
    function createSelectFork(string calldata url) external returns (uint256);
    function envString(string calldata name) external returns (string memory);
    function expectRevert(bytes calldata reason) external;
    function prank(address sender) external;
    function sign(uint256 key, bytes32 digest) external returns (uint8 v, bytes32 r, bytes32 s);
    function warp(uint256 time) external;
}

interface IDomain {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function RECEIVE_WITH_AUTHORIZATION_TYPEHASH() external view returns (bytes32);
}

/// Runs against a copy of Ethereum: the real USDC contract and the real pools.
contract GaslessSwapTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    IUSDC constant USDC = IUSDC(0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48);
    IWETH constant WETH = IWETH(0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2);
    ISwapRouter constant ROUTER = ISwapRouter(0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45);
    address constant USDC_HOLDER = 0x37305B1cD40574E4C5Ce33f8e8306Be057fD7341; // Sky: PSM
    address constant CREATE2_DEPLOYER = 0x4e59b44847b379578588920cA78FbF26c0B4956C;
    address constant BRAVE = 0xbd9420A98a7Bd6B89765e5715e169481602D9c3d;
    address constant RELAYER = address(0x4e1a7);
    uint256 constant USER_KEY = uint256(keccak256("GaslessSwapTest user"));

    GaslessSwap gasless;
    address user;

    function setUp() public {
        vm.createSelectFork(vm.envString("ETH_RPC_URL"));
        gasless = new GaslessSwap(USDC, WETH, ROUTER, BRAVE);
        user = vm.addr(USER_KEY);
        vm.prank(USDC_HOLDER);
        USDC.transfer(user, 250e6);
    }

    function makeOrder() internal view returns (GaslessSwap.Order memory) {
        return GaslessSwap.Order({
            user: user,
            sellAmount: 100e6,
            buyToken: address(0),
            minBuyAmount: 0.001 ether,
            recipient: user,
            networkFee: 0.5e6,
            swapFee: 0.875e6,
            deadline: block.timestamp + 10 minutes,
            salt: bytes32(uint256(1))
        });
    }

    function sign(GaslessSwap.Order memory order) internal returns (bytes memory) {
        bytes32 message = keccak256(
            abi.encode(
                IDomain(address(USDC)).RECEIVE_WITH_AUTHORIZATION_TYPEHASH(),
                order.user,
                address(gasless),
                order.sellAmount,
                uint256(0),
                order.deadline,
                keccak256(abi.encode(order))
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(
            USER_KEY, keccak256(abi.encodePacked("\x19\x01", IDomain(address(USDC)).DOMAIN_SEPARATOR(), message))
        );
        return abi.encodePacked(r, s, v);
    }

    function relay(GaslessSwap.Order memory order, bytes memory signature) internal returns (uint256) {
        vm.prank(RELAYER);
        return gasless.swap(order, 500, signature);
    }

    /// `kGaslessSwapContractAddress` in gasless_swap.cc.
    function testAddressInWallet() public pure {
        bytes32 initCodeHash =
            keccak256(abi.encodePacked(type(GaslessSwap).creationCode, abi.encode(USDC, WETH, ROUTER, BRAVE)));
        bytes32 hash = keccak256(abi.encodePacked(bytes1(0xff), CREATE2_DEPLOYER, bytes32(0), initCodeHash));
        require(address(uint160(uint256(hash))) == 0xCF7bf5cEeE1088a15b2aCFEF8ED3EdDDD20819f3, "address");
    }

    function testSwapsForUserWithoutEth() public {
        GaslessSwap.Order memory order = makeOrder();
        require(user.balance == 0, "user has ETH");
        uint256 usdcBefore = USDC.balanceOf(address(gasless));
        uint256 braveBefore = USDC.balanceOf(BRAVE);
        uint256 ethBefore = address(gasless).balance;

        uint256 bought = relay(order, sign(order));

        require(bought >= order.minBuyAmount && user.balance == bought, "user got the ETH");
        require(USDC.balanceOf(user) == 150e6, "user paid 100 USDC");
        require(USDC.balanceOf(RELAYER) == 0.5e6, "relayer got the network fee");
        require(USDC.balanceOf(BRAVE) == braveBefore + 0.875e6, "Brave got the swap fee");
        require(USDC.balanceOf(address(gasless)) == usdcBefore, "no USDC is left");
        require(address(gasless).balance == ethBefore, "no ETH is left");
    }

    function testBuysToken() public {
        GaslessSwap.Order memory order = makeOrder();
        order.buyToken = address(WETH);

        uint256 bought = relay(order, sign(order));

        require(WETH.balanceOf(user) == bought && user.balance == 0, "user got the token");
    }

    function testRejectsChangedRecipient() public {
        GaslessSwap.Order memory order = makeOrder();
        bytes memory signature = sign(order);
        order.recipient = RELAYER;
        vm.expectRevert("FiatTokenV2: invalid signature");
        relay(order, signature);
    }

    function testRejectsChangedFee() public {
        GaslessSwap.Order memory order = makeOrder();
        bytes memory signature = sign(order);
        order.networkFee = 90e6;
        vm.expectRevert("FiatTokenV2: invalid signature");
        relay(order, signature);
    }

    function testRejectsChangedMinimum() public {
        GaslessSwap.Order memory order = makeOrder();
        bytes memory signature = sign(order);
        order.minBuyAmount = 0;
        vm.expectRevert("FiatTokenV2: invalid signature");
        relay(order, signature);
    }

    function testRejectsSecondUse() public {
        GaslessSwap.Order memory order = makeOrder();
        bytes memory signature = sign(order);
        relay(order, signature);
        vm.expectRevert("FiatTokenV2: authorization is used or canceled");
        relay(order, signature);
    }

    function testRejectsLateOrder() public {
        GaslessSwap.Order memory order = makeOrder();
        bytes memory signature = sign(order);
        vm.warp(order.deadline + 1);
        vm.expectRevert("FiatTokenV2: authorization is expired");
        relay(order, signature);
    }

    function testRejectsBadPrice() public {
        GaslessSwap.Order memory order = makeOrder();
        order.minBuyAmount = 100 ether;
        bytes memory signature = sign(order);
        vm.expectRevert("Too little received");
        relay(order, signature);
    }
}
