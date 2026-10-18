// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.24;

import {ModuleBase} from "./ModuleBase.sol";

interface ICountryRegistry {
    function countryOf(address wallet) external view returns (uint16);
}

/// @notice Receivers must reside in an allowed country (ISO-3166 numeric). Burns are always allowed.
contract CountryAllowModule is ModuleBase {
    ICountryRegistry public immutable registry;
    mapping(uint16 => bool) public isCountryAllowed;

    event CountryAllowed(uint16 indexed country, bool allowed);

    constructor(address compliance_, address owner_, address registry_, uint16[] memory countries)
        ModuleBase(compliance_, owner_)
    {
        registry = ICountryRegistry(registry_);
        for (uint256 i = 0; i < countries.length; i++) {
            isCountryAllowed[countries[i]] = true;
            emit CountryAllowed(countries[i], true);
        }
    }

    function setCountry(uint16 country, bool allowed) external onlyOwner {
        isCountryAllowed[country] = allowed;
        emit CountryAllowed(country, allowed);
    }

    function moduleCheck(address, address to, uint256) external view returns (bool) {
        if (to == address(0)) return true;
        return isCountryAllowed[registry.countryOf(to)];
    }

    function name() external pure returns (string memory) {
        return "CountryAllowModule";
    }
}
