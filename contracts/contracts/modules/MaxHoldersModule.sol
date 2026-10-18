// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {ModuleBase} from "./ModuleBase.sol";

/// @notice Caps the number of distinct holders (Rail C: Companies Act s.42, at most 200).
/// @dev Hooks run after balances change, so a zero balance means the holder has left
///      and a balance equal to the amount received means a new holder has arrived.
contract MaxHoldersModule is ModuleBase {
    uint256 public maxHolders;
    uint256 public holderCount;

    event MaxHoldersSet(uint256 maxHolders);

    constructor(address compliance_, address owner_, uint256 maxHolders_) ModuleBase(compliance_, owner_) {
        maxHolders = maxHolders_;
        emit MaxHoldersSet(maxHolders_);
    }

    function setMaxHolders(uint256 maxHolders_) external onlyOwner {
        maxHolders = maxHolders_;
        emit MaxHoldersSet(maxHolders_);
    }

    function moduleCheck(address from, address to, uint256 value) external view returns (bool) {
        if (to == address(0) || value == 0) return true;
        if (_token().balanceOf(to) > 0) return true; // already a holder
        uint256 projected = holderCount + 1;
        // A full exit by the sender frees a slot in the same transfer.
        if (from != address(0) && from != to && _token().balanceOf(from) == value) projected -= 1;
        return projected <= maxHolders;
    }

    function moduleTransferAction(address from, address to, uint256 value) external override onlyCompliance {
        _arrive(to, value);
        _leave(from);
    }

    function moduleMintAction(address to, uint256 value) external override onlyCompliance {
        _arrive(to, value);
    }

    function moduleBurnAction(address from, uint256) external override onlyCompliance {
        _leave(from);
    }

    function _arrive(address to, uint256 value) private {
        if (value > 0 && _token().balanceOf(to) == value) holderCount += 1;
    }

    function _leave(address from) private {
        if (from != address(0) && _token().balanceOf(from) == 0 && holderCount > 0) holderCount -= 1;
    }

    function name() external pure returns (string memory) {
        return "MaxHoldersModule";
    }
}
