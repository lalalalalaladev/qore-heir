// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Local Hardhat test mock for QoreChain precompiles 0x0a01 and 0x0a02.
contract MockPqcPrecompile {
    function verify(
        address,
        bytes calldata,
        bytes calldata signature
    ) external pure returns (bool) {
        return signature.length >= 4 && keccak256(signature) != keccak256(bytes("INVALID"));
    }

    function isRegistered(address account) external pure returns (bool) {
        return account != address(0);
    }
}
