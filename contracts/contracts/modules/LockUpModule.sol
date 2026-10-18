// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {ModuleBase} from "./ModuleBase.sol";

/// @notice Per-lot lock-ups: units received in a lot cannot be sent on until that lot unlocks.
/// @dev The platform's issuance service adds a lock for each allocation it mints. Only units
///      above the currently locked amount can move in an ordinary transfer. Forced transfers
///      (court orders, recovery) bypass compliance checks, as in ERC-3643.
contract LockUpModule is ModuleBase {
    struct Lock {
        uint128 amount;
        uint64 until;
    }

    mapping(address => Lock[]) private _locks;
    mapping(address => bool) public isLocker;

    uint256 public constant MAX_LOCKS_PER_WALLET = 64;

    event LockAdded(address indexed wallet, uint256 amount, uint64 until);
    event LockerSet(address indexed locker, bool allowed);

    error NotLocker();
    error TooManyLocks();

    constructor(address compliance_, address owner_, address locker) ModuleBase(compliance_, owner_) {
        isLocker[locker] = true;
        emit LockerSet(locker, true);
    }

    function setLocker(address locker, bool allowed) external onlyOwner {
        isLocker[locker] = allowed;
        emit LockerSet(locker, allowed);
    }

    function addLock(address wallet, uint128 amount, uint64 until) external {
        if (!isLocker[msg.sender]) revert NotLocker();
        _prune(wallet);
        if (_locks[wallet].length >= MAX_LOCKS_PER_WALLET) revert TooManyLocks();
        _locks[wallet].push(Lock(amount, until));
        emit LockAdded(wallet, amount, until);
    }

    function lockedBalance(address wallet) public view returns (uint256 locked) {
        Lock[] storage ls = _locks[wallet];
        for (uint256 i = 0; i < ls.length; i++) {
            if (ls[i].until > block.timestamp) locked += ls[i].amount;
        }
    }

    function locksOf(address wallet) external view returns (Lock[] memory) {
        return _locks[wallet];
    }

    function moduleCheck(address from, address, uint256 value) external view returns (bool) {
        if (from == address(0)) return true;
        uint256 bal = _token().balanceOf(from);
        uint256 locked = lockedBalance(from);
        return bal >= locked && bal - locked >= value;
    }

    /// @dev Drops expired locks so the per-wallet array stays small.
    function _prune(address wallet) private {
        Lock[] storage ls = _locks[wallet];
        uint256 i = 0;
        while (i < ls.length) {
            if (ls[i].until <= block.timestamp) {
                ls[i] = ls[ls.length - 1];
                ls.pop();
            } else {
                i++;
            }
        }
    }

    function name() external pure returns (string memory) {
        return "LockUpModule";
    }
}
