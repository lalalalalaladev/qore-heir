import {
  addressFromPublicKey,
  classicalKeyFromPrivate,
  pqKeyFromSeed,
  pqSign,
  pqVerify,
  type PqKeyPair,
} from "@qorechain/qoresign";

export const PQC_VERIFY_PRECOMPILE = "0x0000000000000000000000000000000000000a01";
export const PQC_KEY_STATUS_PRECOMPILE = "0x0000000000000000000000000000000000000a02";
export const QORE_EVM_RPC = "https://evm-testnet.qore.host";

export interface GuardianProfile {
  name: string;
  bech32: string;
  evmAddress: string;
  pqKey: PqKeyPair;
  pqcRegistered: boolean;
  approved: boolean;
  lastSigHex: string;
}

export interface HeirVaultState {
  ownerBech32: string;
  ownerEvm: string;
  ownerPqKey: PqKeyPair;
  beneficiaryEvm: string;
  balanceQor: number;
  heartbeatIntervalSec: number;
  elapsedSec: number;
  threshold: number;
  claimNonce: number;
  claimed: boolean;
  guardians: GuardianProfile[];
}

const enc = new TextEncoder();

function randomAccount(name: string): { bech32: string; evmAddress: string; pqKey: PqKeyPair; name: string } {
  const priv = new Uint8Array(32);
  crypto.getRandomValues(priv);
  const seed = new Uint8Array(32);
  crypto.getRandomValues(seed);

  const classical = classicalKeyFromPrivate(priv, "eth_secp256k1");
  const addr = addressFromPublicKey(classical.publicKey, classical.type);
  const pqKey = pqKeyFromSeed(seed);
  return {
    name,
    bech32: addr.bech32,
    evmAddress: addr.hex,
    pqKey,
  };
}

export function createInitialVaultState(): HeirVaultState {
  const owner = randomAccount("Vault Owner");
  const beneficiary = randomAccount("Beneficiary");
  const g1 = randomAccount("Guardian Alice (Cold Hardware)");
  const g2 = randomAccount("Guardian Bob (Legal Trustee)");
  const g3 = randomAccount("Guardian Carol (Family Backup)");

  return {
    ownerBech32: owner.bech32,
    ownerEvm: owner.evmAddress,
    ownerPqKey: owner.pqKey,
    beneficiaryEvm: beneficiary.evmAddress,
    balanceQor: 25.0,
    heartbeatIntervalSec: 60,
    elapsedSec: 12,
    threshold: 2,
    claimNonce: 1,
    claimed: false,
    guardians: [
      { ...g1, pqcRegistered: true, approved: false, lastSigHex: "" },
      { ...g2, pqcRegistered: true, approved: false, lastSigHex: "" },
      { ...g3, pqcRegistered: true, approved: false, lastSigHex: "" },
    ],
  };
}

export function signHeartbeatPq(state: HeirVaultState): { valid: boolean; sigLen: number; domainMsg: string } {
  const domainMsg = `QOREHEIR_HEARTBEAT|${state.ownerEvm}|${state.claimNonce}`;
  const msgBytes = enc.encode(domainMsg);
  const sig = pqSign(state.ownerPqKey.secretKey, msgBytes);
  const valid = pqVerify(state.ownerPqKey.publicKey, msgBytes, sig);
  return { valid, sigLen: sig.length, domainMsg };
}

export function signGuardianApprovalPq(
  guardian: GuardianProfile,
  beneficiaryEvm: string,
  claimNonce: number,
): { valid: boolean; sigHex: string; sigLen: number } {
  const claimMsg = `QOREHEIR_CLAIM|${beneficiaryEvm}|${claimNonce}`;
  const msgBytes = enc.encode(claimMsg);
  const sig = pqSign(guardian.pqKey.secretKey, msgBytes);
  const valid = pqVerify(guardian.pqKey.publicKey, msgBytes, sig);
  const sigHex = Array.from(sig.slice(0, 18))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return { valid, sigHex: `0x${sigHex}...`, sigLen: sig.length };
}
