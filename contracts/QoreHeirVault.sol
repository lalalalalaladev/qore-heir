// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IPQCPrecompile
/// @notice Interfaces for QoreChain's native Post-Quantum Cryptography EVM precompiles.
interface IPQCVerify {
    function verify(
        address account,
        bytes calldata message,
        bytes calldata signature
    ) external view returns (bool);
}

interface IPQCKeyStatus {
    function isRegistered(address account) external view returns (bool);
}

/// @title QoreHeirVault
/// @notice Post-Quantum Dead-Man's Switch & Multi-Guardian Inheritance Vault.
///         Uses QoreChain precompiles 0x0a01 (pqcVerify) and 0x0a02 (pqcKeyStatus).
contract QoreHeirVault {
    address public constant PQC_VERIFY_PRECOMPILE = address(0x0000000000000000000000000000000000000a01);
    address public constant PQC_KEY_STATUS_PRECOMPILE = address(0x0000000000000000000000000000000000000a02);

    address public immutable owner;
    address public beneficiary;
    uint256 public heartbeatInterval;
    uint256 public lastHeartbeat;
    uint256 public threshold;
    uint256 public claimNonce;
    bool public claimed;
    bool private _locked;

    address[] public guardians;
    mapping(address => bool) public isGuardian;

    event Deposited(address indexed sender, uint256 amount);
    event HeartbeatPinged(address indexed owner, uint256 timestamp, uint256 nonce);
    event InheritanceClaimed(address indexed beneficiary, uint256 amount, uint256 guardianApprovals);
    event EmergencyCancelled(address indexed owner, uint256 refundedAmount);

    modifier nonReentrant() {
        require(!_locked, "REENTRANCY_GUARD");
        _locked = true;
        _;
        _locked = false;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "ONLY_OWNER");
        _;
    }

    constructor(
        address _beneficiary,
        uint256 _heartbeatInterval,
        address[] memory _guardians,
        uint256 _threshold
    ) payable {
        require(_beneficiary != address(0), "ZERO_BENEFICIARY");
        require(_heartbeatInterval >= 30, "INTERVAL_TOO_SHORT");
        require(_guardians.length >= _threshold && _threshold > 0, "INVALID_THRESHOLD");

        owner = msg.sender;
        beneficiary = _beneficiary;
        heartbeatInterval = _heartbeatInterval;
        lastHeartbeat = block.timestamp;
        threshold = _threshold;

        for (uint256 i = 0; i < _guardians.length; i++) {
            address g = _guardians[i];
            require(g != address(0) && !isGuardian[g], "INVALID_GUARDIAN");
            isGuardian[g] = true;
            guardians.push(g);
        }
    }

    receive() external payable {
        emit Deposited(msg.sender, msg.value);
    }

    function timeUntilClaimable() public view returns (uint256) {
        uint256 deadline = lastHeartbeat + heartbeatInterval;
        if (block.timestamp >= deadline) return 0;
        return deadline - block.timestamp;
    }

    function isGuardianPqcActive(address guardian) public view returns (bool) {
        if (!isGuardian[guardian]) return false;
        (bool ok, bytes memory data) = PQC_KEY_STATUS_PRECOMPILE.staticcall(
            abi.encodeWithSelector(IPQCKeyStatus.isRegistered.selector, guardian)
        );
        if (!ok || data.length < 32) return false;
        return abi.decode(data, (bool));
    }

    function pingHeartbeat(bytes calldata pqSignature) external onlyOwner {
        require(!claimed, "ALREADY_CLAIMED");
        bytes memory domainMsg = abi.encodePacked("QOREHEIR_HEARTBEAT|", address(this), "|", claimNonce);
        (bool ok, bytes memory data) = PQC_VERIFY_PRECOMPILE.staticcall(
            abi.encodeWithSelector(IPQCVerify.verify.selector, owner, domainMsg, pqSignature)
        );
        require(ok && data.length >= 32 && abi.decode(data, (bool)), "INVALID_PQC_HEARTBEAT");

        lastHeartbeat = block.timestamp;
        claimNonce += 1;
        emit HeartbeatPinged(owner, lastHeartbeat, claimNonce);
    }

    function claimInheritance(
        address[] calldata approvingGuardians,
        bytes[] calldata pqSignatures
    ) external nonReentrant {
        require(!claimed, "ALREADY_CLAIMED");
        require(block.timestamp >= lastHeartbeat + heartbeatInterval, "HEARTBEAT_ACTIVE");
        require(approvingGuardians.length == pqSignatures.length, "LENGTH_MISMATCH");
        require(approvingGuardians.length >= threshold, "INSUFFICIENT_GUARDIANS");

        bytes memory claimMsg = abi.encodePacked(
            "QOREHEIR_CLAIM|",
            address(this),
            "|",
            beneficiary,
            "|",
            claimNonce
        );

        for (uint256 i = 0; i < approvingGuardians.length; i++) {
            address g = approvingGuardians[i];
            require(isGuardian[g], "NOT_GUARDIAN");
            for (uint256 j = 0; j < i; j++) {
                require(approvingGuardians[j] != g, "DUPLICATE_GUARDIAN");
            }
            (bool ok, bytes memory data) = PQC_VERIFY_PRECOMPILE.staticcall(
                abi.encodeWithSelector(IPQCVerify.verify.selector, g, claimMsg, pqSignatures[i])
            );
            require(ok && data.length >= 32 && abi.decode(data, (bool)), "INVALID_GUARDIAN_PQC");
        }

        claimed = true;
        claimNonce += 1;
        uint256 payout = address(this).balance;
        (bool sent, ) = payable(beneficiary).call{value: payout}("");
        require(sent, "PAYOUT_FAILED");

        emit InheritanceClaimed(beneficiary, payout, approvingGuardians.length);
    }

    function emergencyCancelAndWithdraw() external onlyOwner nonReentrant {
        require(!claimed, "ALREADY_CLAIMED");
        claimed = true;
        uint256 balance = address(this).balance;
        (bool sent, ) = payable(owner).call{value: balance}("");
        require(sent, "REFUND_FAILED");
        emit EmergencyCancelled(owner, balance);
    }
}
