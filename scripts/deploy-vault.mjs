/**
 * Live testnet deploy for QoreHeir:
 * Deploys QoreHeirVault.sol to the QoreChain EVM testnet and prints the
 * contract address + deploy tx hash.
 *
 * Usage (after `npx hardhat compile`):
 *   QORE_MNEMONIC="word1 word2 ..." node scripts/deploy-vault.mjs
 */
import { readFileSync } from "node:fs";
import { ethers } from "ethers";

const RPC_URL = "https://evm-testnet.qore.host";
const EXPECTED_QOR = "qor147w6st206ypnr39ggxmduqc62pzn3mq8tzt0c6";

async function main() {
  const mnemonic = process.env.QORE_MNEMONIC;
  if (!mnemonic) {
    console.error("Set QORE_MNEMONIC in your environment.");
    process.exit(1);
  }

  const artifact = JSON.parse(
    readFileSync(
      new URL(
        "../artifacts/contracts/QoreHeirVault.sol/QoreHeirVault.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const net = await provider.getNetwork();
  console.log("EVM chainId:", net.chainId.toString());

  const wallet = ethers.Wallet.fromPhrase(mnemonic, provider);
  console.log("Deployer EVM address:", wallet.address);
  const balance = await provider.getBalance(wallet.address);
  console.log("Deployer EVM balance:", ethers.formatEther(balance), "QOR");
  if (balance === 0n) {
    console.error(
      "EVM balance is 0; fund this address on the EVM testnet first (faucet or transfer), then re-run.",
    );
    process.exit(1);
  }

  // Beneficiary = deployer; guardians = 3 distinct addresses from the same
  // mnemonic (EVM paths /1, /2, /3); threshold 2 of 3.
  // NOTE: ethers.Wallet.fromPhrase IGNORES its path argument (always /0),
  // so derive guardians via HDNodeWallet.fromPhrase(mnemonic, path).
  const beneficiary = wallet.address;
  const guardians = [1, 2, 3].map(
    (i) =>
      ethers.HDNodeWallet.fromPhrase(mnemonic, `m/44'/60'/0'/0/${i}`).address,
  );
  console.log("Beneficiary:", beneficiary);
  console.log("Guardians:", guardians.join(", "));

  // Fund the vault with 0.5 QOR if the balance allows (keep a buffer for gas).
  const value =
    balance > ethers.parseEther("0.6")
      ? ethers.parseEther("0.5")
      : balance - ethers.parseEther("0.1");
  console.log("Vault funding value:", ethers.formatEther(value), "QOR");

  const factory = new ethers.ContractFactory(
    artifact.abi,
    artifact.bytecode,
    wallet,
  );
  const vault = await factory.deploy(beneficiary, 60, guardians, 2, { value });
  console.log("Deploy tx hash:", vault.deploymentTransaction().hash);
  await vault.waitForDeployment();
  console.log("QoreHeirVault deployed at:", await vault.getAddress());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
