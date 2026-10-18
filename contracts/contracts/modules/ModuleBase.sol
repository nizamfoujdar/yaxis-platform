// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IModule} from "../compliance/IModule.sol";

interface IBoundCompliance {
    function token() external view returns (address);
}

/// @dev Shared plumbing: each module instance serves exactly one compliance contract.
abstract contract ModuleBase is IModule, Ownable {
    address public immutable compliance;

    error OnlyCompliance();

    modifier onlyCompliance() {
        if (msg.sender != compliance) revert OnlyCompliance();
        _;
    }

    constructor(address compliance_, address owner_) Ownable(owner_) {
        compliance = compliance_;
    }

    function _token() internal view returns (IERC20) {
        return IERC20(IBoundCompliance(compliance).token());
    }

    function moduleTransferAction(address, address, uint256) external virtual onlyCompliance {}
    function moduleMintAction(address, uint256) external virtual onlyCompliance {}
    function moduleBurnAction(address, uint256) external virtual onlyCompliance {}
}
