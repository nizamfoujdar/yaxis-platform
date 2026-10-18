// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title EvidenceAnchor
/// @notice Write-once daily anchors of the platform's hash-chained evidence log and data-room roots.
contract EvidenceAnchor is AccessControl {
    bytes32 public constant ANCHOR_ROLE = keccak256("ANCHOR_ROLE");

    struct Anchor {
        bytes32 root;
        uint64 entryCount;
        uint64 anchoredAt;
    }

    /// @dev key: keccak256(abi.encode(scope, period)), e.g. scope "evidence", period 20261019
    mapping(bytes32 => Anchor) private _anchors;

    event Anchored(string scope, uint256 indexed period, bytes32 root, uint64 entryCount);

    error AlreadyAnchored(string scope, uint256 period);

    constructor(address admin, address anchorer) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ANCHOR_ROLE, anchorer);
    }

    function anchor(string calldata scope, uint256 period, bytes32 root, uint64 entryCount)
        external
        onlyRole(ANCHOR_ROLE)
    {
        bytes32 key = keccak256(abi.encode(scope, period));
        if (_anchors[key].anchoredAt != 0) revert AlreadyAnchored(scope, period);
        _anchors[key] = Anchor(root, entryCount, uint64(block.timestamp));
        emit Anchored(scope, period, root, entryCount);
    }

    function anchorOf(string calldata scope, uint256 period) external view returns (Anchor memory) {
        return _anchors[keccak256(abi.encode(scope, period))];
    }
}
