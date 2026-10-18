// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";

/// @title IdentityRegistry
/// @notice Network-wide register of verified investor wallets (ERC-3643 IdentityRegistry subset).
/// @dev No personal data is stored on-chain: only an opaque investor reference (hash of the
///      platform investor id), an ISO-3166 numeric country code and the KYC expiry time.
contract IdentityRegistry is AccessControl {
    bytes32 public constant AGENT_ROLE = keccak256("AGENT_ROLE");

    struct Identity {
        bool exists;
        uint16 country;
        uint64 kycExpiry;
        bytes32 investorRef;
    }

    mapping(address => Identity) private _identities;

    event IdentityRegistered(address indexed wallet, bytes32 indexed investorRef, uint16 country, uint64 kycExpiry);
    event IdentityUpdated(address indexed wallet, uint16 country, uint64 kycExpiry);
    event IdentityRemoved(address indexed wallet, bytes32 indexed investorRef);

    error IdentityExists(address wallet);
    error IdentityMissing(address wallet);
    error ZeroAddress();

    constructor(address admin, address agent) {
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(AGENT_ROLE, agent);
    }

    function registerIdentity(address wallet, bytes32 investorRef, uint16 country, uint64 kycExpiry)
        external
        onlyRole(AGENT_ROLE)
    {
        if (wallet == address(0)) revert ZeroAddress();
        if (_identities[wallet].exists) revert IdentityExists(wallet);
        _identities[wallet] = Identity(true, country, kycExpiry, investorRef);
        emit IdentityRegistered(wallet, investorRef, country, kycExpiry);
    }

    function updateIdentity(address wallet, uint16 country, uint64 kycExpiry) external onlyRole(AGENT_ROLE) {
        Identity storage id = _identities[wallet];
        if (!id.exists) revert IdentityMissing(wallet);
        id.country = country;
        id.kycExpiry = kycExpiry;
        emit IdentityUpdated(wallet, country, kycExpiry);
    }

    function removeIdentity(address wallet) external onlyRole(AGENT_ROLE) {
        Identity memory id = _identities[wallet];
        if (!id.exists) revert IdentityMissing(wallet);
        delete _identities[wallet];
        emit IdentityRemoved(wallet, id.investorRef);
    }

    /// @notice True when the wallet is registered and its KYC has not expired.
    function isVerified(address wallet) public view returns (bool) {
        Identity memory id = _identities[wallet];
        return id.exists && id.kycExpiry >= block.timestamp;
    }

    function countryOf(address wallet) external view returns (uint16) {
        return _identities[wallet].country;
    }

    function investorRefOf(address wallet) external view returns (bytes32) {
        return _identities[wallet].investorRef;
    }

    function identityOf(address wallet) external view returns (Identity memory) {
        return _identities[wallet];
    }
}
