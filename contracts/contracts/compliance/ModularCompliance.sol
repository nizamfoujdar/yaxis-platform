// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IModule} from "./IModule.sol";

/// @title ModularCompliance
/// @notice Runs every bound module's check before a transfer, and its hooks after (ERC-3643 subset).
/// @dev One compliance contract per security class. The token is bound once; the owner
///      (the asset's governance key) adds or removes modules.
contract ModularCompliance is Ownable {
    address public token;
    address[] private _modules;
    mapping(address => bool) public isModuleBound;

    uint256 public constant MAX_MODULES = 16;

    event TokenBound(address indexed token);
    event ModuleAdded(address indexed module, string name);
    event ModuleRemoved(address indexed module);

    error TokenAlreadyBound();
    error OnlyToken();
    error ModuleAlreadyBound(address module);
    error ModuleNotBound(address module);
    error TooManyModules();

    modifier onlyToken() {
        if (msg.sender != token) revert OnlyToken();
        _;
    }

    constructor(address owner_) Ownable(owner_) {}

    function bindToken(address token_) external onlyOwner {
        if (token != address(0)) revert TokenAlreadyBound();
        token = token_;
        emit TokenBound(token_);
    }

    function addModule(address module) external onlyOwner {
        if (isModuleBound[module]) revert ModuleAlreadyBound(module);
        if (_modules.length >= MAX_MODULES) revert TooManyModules();
        isModuleBound[module] = true;
        _modules.push(module);
        emit ModuleAdded(module, IModule(module).name());
    }

    function removeModule(address module) external onlyOwner {
        if (!isModuleBound[module]) revert ModuleNotBound(module);
        uint256 n = _modules.length;
        for (uint256 i = 0; i < n; i++) {
            if (_modules[i] == module) {
                _modules[i] = _modules[n - 1];
                _modules.pop();
                break;
            }
        }
        isModuleBound[module] = false;
        emit ModuleRemoved(module);
    }

    function getModules() external view returns (address[] memory) {
        return _modules;
    }

    /// @notice True only when every module allows the transfer. `from == 0` is a mint.
    function canTransfer(address from, address to, uint256 value) external view returns (bool) {
        uint256 n = _modules.length;
        for (uint256 i = 0; i < n; i++) {
            if (!IModule(_modules[i]).moduleCheck(from, to, value)) return false;
        }
        return true;
    }

    /// @notice Returns the name of the first module that blocks the transfer, or "" if none.
    function blockingModule(address from, address to, uint256 value) external view returns (string memory) {
        uint256 n = _modules.length;
        for (uint256 i = 0; i < n; i++) {
            if (!IModule(_modules[i]).moduleCheck(from, to, value)) return IModule(_modules[i]).name();
        }
        return "";
    }

    function transferred(address from, address to, uint256 value) external onlyToken {
        uint256 n = _modules.length;
        for (uint256 i = 0; i < n; i++) IModule(_modules[i]).moduleTransferAction(from, to, value);
    }

    function created(address to, uint256 value) external onlyToken {
        uint256 n = _modules.length;
        for (uint256 i = 0; i < n; i++) IModule(_modules[i]).moduleMintAction(to, value);
    }

    function destroyed(address from, uint256 value) external onlyToken {
        uint256 n = _modules.length;
        for (uint256 i = 0; i < n; i++) IModule(_modules[i]).moduleBurnAction(from, value);
    }
}
