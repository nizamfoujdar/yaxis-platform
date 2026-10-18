// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

interface IIdentityRegistry {
    function isVerified(address wallet) external view returns (bool);
    function investorRefOf(address wallet) external view returns (bytes32);
}

interface ICompliance {
    function canTransfer(address from, address to, uint256 value) external view returns (bool);
    function transferred(address from, address to, uint256 value) external;
    function created(address to, uint256 value) external;
    function destroyed(address from, uint256 value) external;
}

/// @title PropstockToken
/// @notice Permissioned security token for one security class (ERC-3643 compatible subset).
/// @dev The token is a register entry for a legal instrument (SPV share, fund unit), never the
///      property itself. Every ordinary transfer and mint requires a verified receiver and a
///      passing compliance check. Agents (the platform's settlement key) can mint, burn, force
///      transfers for settlement or court orders, freeze tokens and recover lost wallets.
contract PropstockToken is ERC20, AccessControl, Pausable {
    bytes32 public constant AGENT_ROLE = keccak256("AGENT_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    IIdentityRegistry public immutable identityRegistry;
    ICompliance public immutable compliance;

    /// @notice sha256 of the offer document the holders' rights are defined by.
    bytes32 public documentHash;
    string public documentUri;
    string public legalTermsVersion;

    mapping(address => bool) public isFrozen;
    mapping(address => uint256) public frozenTokens;

    bool private _forced;

    event DocumentSet(bytes32 documentHash, string documentUri, string legalTermsVersion);
    event AddressFrozen(address indexed wallet, bool frozen, address indexed agent);
    event TokensFrozen(address indexed wallet, uint256 amount);
    event TokensUnfrozen(address indexed wallet, uint256 amount);
    event ForcedTransfer(address indexed from, address indexed to, uint256 amount, bytes32 indexed ref);
    event RecoverySuccess(address indexed lostWallet, address indexed newWallet, bytes32 indexed investorRef);

    error ReceiverNotVerified(address to);
    error TransferNotCompliant(address from, address to, uint256 value);
    error WalletFrozen(address wallet);
    error InsufficientFreeBalance(address wallet, uint256 free, uint256 value);
    error RecoveryIdentityMismatch();
    error AmountExceedsFrozen(address wallet, uint256 frozen, uint256 value);

    constructor(
        string memory name_,
        string memory symbol_,
        address registry_,
        address compliance_,
        address admin,
        address agent
    ) ERC20(name_, symbol_) {
        identityRegistry = IIdentityRegistry(registry_);
        compliance = ICompliance(compliance_);
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(AGENT_ROLE, agent);
    }

    /// @notice Units are whole: one token is one unit of the security class.
    function decimals() public pure override returns (uint8) {
        return 0;
    }

    // ---------------------------------------------------------------- admin

    function setDocument(bytes32 hash_, string calldata uri_, string calldata terms_)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        documentHash = hash_;
        documentUri = uri_;
        legalTermsVersion = terms_;
        emit DocumentSet(hash_, uri_, terms_);
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    // ---------------------------------------------------------------- agent

    function mint(address to, uint256 amount) external onlyRole(AGENT_ROLE) {
        _mint(to, amount);
    }

    function burn(address from, uint256 amount) external onlyRole(AGENT_ROLE) {
        uint256 free = balanceOf(from) - frozenTokens[from];
        if (amount > free) _unfreezeTo(from, balanceOf(from) - amount);
        _burn(from, amount);
    }

    /// @notice Settlement or court-ordered transfer. Skips compliance modules and sender
    ///         restrictions (as in ERC-3643) but still requires a verified receiver.
    /// @param ref Business reference (trade id, court order id) for the audit trail.
    function forcedTransfer(address from, address to, uint256 amount, bytes32 ref)
        external
        onlyRole(AGENT_ROLE)
        returns (bool)
    {
        uint256 free = balanceOf(from) - frozenTokens[from];
        if (amount > free) _unfreezeTo(from, balanceOf(from) - amount);
        _forced = true;
        _transfer(from, to, amount);
        _forced = false;
        emit ForcedTransfer(from, to, amount, ref);
        return true;
    }

    /// @notice Settlement leg for a listing: moves units that were frozen when the seller listed
    ///         them, releasing the freeze and transferring in one transaction.
    function transferFrozen(address from, address to, uint256 amount, bytes32 ref)
        external
        onlyRole(AGENT_ROLE)
        returns (bool)
    {
        if (amount > frozenTokens[from]) revert AmountExceedsFrozen(from, frozenTokens[from], amount);
        frozenTokens[from] -= amount;
        emit TokensUnfrozen(from, amount);
        _forced = true;
        _transfer(from, to, amount);
        _forced = false;
        emit ForcedTransfer(from, to, amount, ref);
        return true;
    }

    function setAddressFrozen(address wallet, bool frozen) external onlyRole(AGENT_ROLE) {
        isFrozen[wallet] = frozen;
        emit AddressFrozen(wallet, frozen, msg.sender);
    }

    function freezePartialTokens(address wallet, uint256 amount) external onlyRole(AGENT_ROLE) {
        uint256 free = balanceOf(wallet) - frozenTokens[wallet];
        if (amount > free) revert InsufficientFreeBalance(wallet, free, amount);
        frozenTokens[wallet] += amount;
        emit TokensFrozen(wallet, amount);
    }

    function unfreezePartialTokens(address wallet, uint256 amount) external onlyRole(AGENT_ROLE) {
        if (amount > frozenTokens[wallet]) revert AmountExceedsFrozen(wallet, frozenTokens[wallet], amount);
        frozenTokens[wallet] -= amount;
        emit TokensUnfrozen(wallet, amount);
    }

    /// @notice Moves a lost wallet's whole position to a new wallet of the same investor.
    function recoveryAddress(address lostWallet, address newWallet) external onlyRole(AGENT_ROLE) returns (bool) {
        bytes32 ref = identityRegistry.investorRefOf(lostWallet);
        if (ref == bytes32(0) || identityRegistry.investorRefOf(newWallet) != ref) revert RecoveryIdentityMismatch();
        uint256 bal = balanceOf(lostWallet);
        uint256 frozenAmt = frozenTokens[lostWallet];
        frozenTokens[lostWallet] = 0;
        _forced = true;
        _transfer(lostWallet, newWallet, bal);
        _forced = false;
        frozenTokens[newWallet] += frozenAmt;
        if (isFrozen[lostWallet]) isFrozen[newWallet] = true;
        isFrozen[lostWallet] = true;
        emit RecoverySuccess(lostWallet, newWallet, ref);
        return true;
    }

    // ---------------------------------------------------------------- views

    function freeBalanceOf(address wallet) external view returns (uint256) {
        return balanceOf(wallet) - frozenTokens[wallet];
    }

    // ---------------------------------------------------------------- core

    function _unfreezeTo(address wallet, uint256 newFrozen) private {
        uint256 released = frozenTokens[wallet] - newFrozen;
        frozenTokens[wallet] = newFrozen;
        emit TokensUnfrozen(wallet, released);
    }

    function _update(address from, address to, uint256 value) internal override {
        bool isMint = from == address(0);
        bool isBurn = to == address(0);

        if (!isBurn && !identityRegistry.isVerified(to)) revert ReceiverNotVerified(to);

        if (!isMint && !isBurn && !_forced) {
            _requireNotPaused();
            if (isFrozen[from]) revert WalletFrozen(from);
            if (isFrozen[to]) revert WalletFrozen(to);
            uint256 free = balanceOf(from) - frozenTokens[from];
            if (value > free) revert InsufficientFreeBalance(from, free, value);
            if (!compliance.canTransfer(from, to, value)) revert TransferNotCompliant(from, to, value);
        } else if (isMint) {
            if (!compliance.canTransfer(address(0), to, value)) revert TransferNotCompliant(from, to, value);
        }

        super._update(from, to, value);

        if (isMint) compliance.created(to, value);
        else if (isBurn) compliance.destroyed(from, value);
        else compliance.transferred(from, to, value);
    }
}
