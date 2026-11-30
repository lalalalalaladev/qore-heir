# QoreHeir Security Audit Summary

## Contract: `contracts/QoreHeirVault.sol`
1. **Reentrancy Protection**: Both `claimInheritance()` and `emergencyCancelAndWithdraw()` use `nonReentrant` plus Checks-Effects-Interactions (`claimed = true` before `.call{value: ...}("")`).
2. **Replay & Cross-Vault Protection**: Every `pingHeartbeat()` and `claimInheritance()` binds `address(this)` and monotonically increasing `claimNonce` into the signed domain message (`QOREHEIR_HEARTBEAT|...` and `QOREHEIR_CLAIM|...`).
3. **Duplicate Guardian Prevention**: `claimInheritance()` checks `approvingGuardians[j] != g` for all `j < i` so a single compromised guardian cannot satisfy `threshold` twice.
4. **Native PQC Precompile Verification**: Signatures are verified on-chain via QoreChain precompile `0x0000000000000000000000000000000000000a01` (`pqcVerify`) and guardian registration via `0x0000000000000000000000000000000000000a02` (`pqcKeyStatus`).
5. **Owner Escape Hatch**: Owner retains `emergencyCancelAndWithdraw()` prior to claim completion.
