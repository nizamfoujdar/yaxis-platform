// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {ModuleBase} from "./ModuleBase.sol";

/// @notice Caps any single wallet's balance (offer-document concentration limit).
contract MaxBalanceModule is ModuleBase {
    uint256 public maxBalance;

    event MaxBalanceSet(uint256 maxBalance);

    constructor(address compliance_, address owner_, uint256 maxBalance_) ModuleBase(compliance_, owner_) {
        maxBalance = maxBalance_;
        emit MaxBalanceSet(maxBalance_);
    }

    function setMaxBalance(uint256 maxBalance_) external onlyOwner {
        maxBalance = maxBalance_;
        emit MaxBalanceSet(maxBalance_);
    }

    function moduleCheck(address from, address to, uint256 value) external view returns (bool) {
        if (to == address(0) || from == to) return true;
        return _token().balanceOf(to) + value <= maxBalance;
    }

    function name() external pure returns (string memory) {
        return "MaxBalanceModule";
    }
}
