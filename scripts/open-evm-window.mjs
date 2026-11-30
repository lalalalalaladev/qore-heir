/**
 * Opens a BROAD EVM authorisation window for the QoreX wallet on
 * qorechain-diana, so EVM-lane transactions (including contract creation)
 * are admitted.
 *
 * Why this exists: on QoreChain an EVM transaction is admitted only from an
 * account with a registered ML-DSA-87 key AND a live authorisation window
 * (MsgOpenEVMWindow, signed hybrid on the native lane). The QoreShield
 * runner opened a NARROW window (allowedTargets: [0x...dEaD]) which refuses
 * contract creation, so the QoreHeirVault deploy was rejected. This script
 * opens a replacement window with NO allowedTargets (empty = any recipient,
 * contract creation allowed). Opening replaces any existing window.
 *
 * Usage:
 *   QORE_MNEMONIC="word1 word2 ..." node scripts/open-evm-window.mjs
 */
import {
  createClient,
  EthNativeSigner,
  deriveUnifiedAccount,
  fetchEvmWindow,
  getJson,
  openEvmWindowMsg,
} from "@qorechain/sdk";
import { StargateClient } from "@cosmjs/stargate";

const EXPECTED_QOR = "qor147w6st206ypnr39ggxmduqc62pzn3mq8tzt0c6";
const REST = "https://api-testnet.qore.host";
const RPC = "https://rpc-testnet.qore.host";

// Broad window: 10,000 blocks, 10 EVM txs, 20 QOR total value cap
// (value + max fee of every admitted tx). No allowedTargets = any
// recipient, contract creation admitted. No nativeOnly restriction.
const WINDOW = { blocks: 10000, maxTxs: 10, maxValue: "20000000" };

async function main() {
  const mnemonic = process.env.QORE_MNEMONIC;
  if (!mnemonic) {
    console.error("Set QORE_MNEMONIC in your environment.");
    process.exit(1);
  }

  const sdk = createClient({
    network: "testnet",
    endpoints: { rpc: RPC, rest: REST, evmRpc: "https://evm-testnet.qore.host" },
  });
  const acc = await deriveUnifiedAccount(mnemonic);
  const address = acc.cosmos;
  console.log("Account:", address);
  if (address !== EXPECTED_QOR) {
    console.error("Derived address does not match the expected QoreX wallet; aborting.");
    process.exit(1);
  }

  const existing = await fetchEvmWindow({ rest: REST, address });
  console.log(
    "Existing window:",
    JSON.stringify({ found: existing.found, live: existing.live, allowedTargets: existing.allowedTargets, remainingBlocks: String(existing.remainingBlocks ?? "") }),
  );
  if (existing.found && existing.live && existing.allowedTargets.length === 0) {
    console.log("Broad EVM window already live, skipping broadcast.");
    return;
  }

  const transport = await StargateClient.connect(sdk.network.endpoints.rpc);
  const chainId = await transport.getChainId();
  const auth = await getJson(
    `${REST}/cosmos/auth/v1beta1/accounts/${address}`,
  );
  const accountNumber = BigInt(auth.account.account_number);
  const sequence = BigInt(auth.account.sequence);
  const signer = new EthNativeSigner(acc, { rest: REST });
  const fee = { amount: [{ denom: "uqor", amount: "45000" }], gas: "300000" };

  const windowMsg = openEvmWindowMsg({ sender: address, ...WINDOW });
  const res = await signer.signAndBroadcast(transport, {
    accountNumber,
    sequence,
    chainId,
    messages: [windowMsg],
    fee,
    memo: "QoreHeir: open broad EVM window (deploy + drill)",
  });
  console.log("OpenEVMWindow txHash:", res.transactionHash, "code:", res.code);
  if (res.code !== 0) {
    console.error("Window open failed, aborting.");
    process.exit(1);
  }

  const after = await fetchEvmWindow({ rest: REST, address });
  console.log(
    "Window now:",
    JSON.stringify({ live: after.live, allowedTargets: after.allowedTargets, remainingBlocks: String(after.remainingBlocks ?? ""), remainingTxs: String(after.remainingTxs ?? ""), remainingValue: String(after.remainingValue ?? "") }),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
