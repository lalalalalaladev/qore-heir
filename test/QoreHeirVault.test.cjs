const { expect } = require("chai");
const { ethers, network } = require("hardhat");

describe("QoreHeirVault (Post-Quantum Inheritance)", function () {
  async function deployWithMockPrecompiles() {
    const [owner, beneficiary, g1, g2, g3, attacker] = await ethers.getSigners();

    const MockFactory = await ethers.getContractFactory("MockPqcPrecompile");
    const mock = await MockFactory.deploy();
    await mock.waitForDeployment();
    const runtimeCode = await ethers.provider.getCode(await mock.getAddress());

    await network.provider.send("hardhat_setCode", [
      "0x0000000000000000000000000000000000000a01",
      runtimeCode,
    ]);
    await network.provider.send("hardhat_setCode", [
      "0x0000000000000000000000000000000000000a02",
      runtimeCode,
    ]);

    const VaultFactory = await ethers.getContractFactory("QoreHeirVault");
    const vault = await VaultFactory.deploy(
      beneficiary.address,
      60, // 60s heartbeat interval
      [g1.address, g2.address, g3.address],
      2, // 2-of-3 guardians
      { value: ethers.parseEther("5.0") }
    );
    await vault.waitForDeployment();

    return { vault, owner, beneficiary, g1, g2, g3, attacker };
  }

  it("checks guardian PQC key status via precompile 0x0a02", async function () {
    const { vault, g1, attacker } = await deployWithMockPrecompiles();
    expect(await vault.isGuardianPqcActive(g1.address)).to.equal(true);
    expect(await vault.isGuardianPqcActive(attacker.address)).to.equal(false);
  });

  it("allows owner to ping heartbeat with valid ML-DSA-87 signature and blocks early claim", async function () {
    const { vault, g1, g2 } = await deployWithMockPrecompiles();
    const validSig = ethers.toUtf8Bytes("MLDSA87_VALID_SIG");

    await expect(vault.pingHeartbeat(validSig)).to.emit(vault, "HeartbeatPinged");

    await expect(
      vault.claimInheritance([g1.address, g2.address], [validSig, validSig])
    ).to.be.revertedWith("HEARTBEAT_ACTIVE");
  });

  it("releases inheritance to beneficiary after timeout with 2-of-3 valid PQC guardian signatures", async function () {
    const { vault, beneficiary, g1, g2 } = await deployWithMockPrecompiles();
    const validSig = ethers.toUtf8Bytes("MLDSA87_VALID_SIG");

    await network.provider.send("evm_increaseTime", [65]);
    await network.provider.send("evm_mine");

    const before = await ethers.provider.getBalance(beneficiary.address);
    await expect(
      vault.claimInheritance([g1.address, g2.address], [validSig, validSig])
    ).to.emit(vault, "InheritanceClaimed");
    const after = await ethers.provider.getBalance(beneficiary.address);

    expect(after - before).to.equal(ethers.parseEther("5.0"));
    expect(await vault.claimed()).to.equal(true);
  });

  it("rejects duplicate guardians or invalid PQC signature", async function () {
    const { vault, g1, g2 } = await deployWithMockPrecompiles();
    const validSig = ethers.toUtf8Bytes("MLDSA87_VALID_SIG");
    const invalidSig = ethers.toUtf8Bytes("INVALID");

    await network.provider.send("evm_increaseTime", [65]);
    await network.provider.send("evm_mine");

    await expect(
      vault.claimInheritance([g1.address, g1.address], [validSig, validSig])
    ).to.be.revertedWith("DUPLICATE_GUARDIAN");

    await expect(
      vault.claimInheritance([g1.address, g2.address], [validSig, invalidSig])
    ).to.be.revertedWith("INVALID_GUARDIAN_PQC");
  });

  it("allows owner emergency cancel and full refund", async function () {
    const { vault } = await deployWithMockPrecompiles();
    await expect(vault.emergencyCancelAndWithdraw()).to.emit(vault, "EmergencyCancelled");
    expect(await vault.claimed()).to.equal(true);
  });
});
