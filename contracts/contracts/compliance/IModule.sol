// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

/// @notice A compliance rule plugged into ModularCompliance (ERC-3643 module subset).
/// @dev `moduleCheck` must be side-effect free. The action hooks run after balances change
///      and may only be called by the compliance contract the module is bound to.
interface IModule {
    function moduleCheck(address from, address to, uint256 value) external view returns (bool);
    function moduleTransferAction(address from, address to, uint256 value) external;
    function moduleMintAction(address to, uint256 value) external;
    function moduleBurnAction(address from, uint256 value) external;
    function name() external pure returns (string memory);
}
