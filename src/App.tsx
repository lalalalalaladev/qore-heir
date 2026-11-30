import { useState } from "react";
import {
  createInitialVaultState,
  PQC_KEY_STATUS_PRECOMPILE,
  PQC_VERIFY_PRECOMPILE,
  QORE_EVM_RPC,
  signGuardianApprovalPq,
  signHeartbeatPq,
  type HeirVaultState,
} from "./heirEngine";

export default function App() {
  const [vault, setVault] = useState<HeirVaultState>(() => createInitialVaultState());
  const [log, setLog] = useState<string>(
    `Vault initialized on ${QORE_EVM_RPC}. Precompiles: pqcVerify (${PQC_VERIFY_PRECOMPILE}) & pqcKeyStatus (${PQC_KEY_STATUS_PRECOMPILE}).`,
  );

  const remaining = Math.max(0, vault.heartbeatIntervalSec - vault.elapsedSec);
  const expired = remaining === 0;
  const approvals = vault.guardians.filter((g) => g.approved).length;

  function handlePingHeartbeat() {
    if (vault.claimed) {
      setLog("Vault already claimed. Reset demo to start a new inheritance cycle.");
      return;
    }
    const res = signHeartbeatPq(vault);
    setVault((prev) => ({
      ...prev,
      elapsedSec: 0,
      claimNonce: prev.claimNonce + 1,
      guardians: prev.guardians.map((g) => ({ ...g, approved: false, lastSigHex: "" })),
    }));
    setLog(
      `ML-DSA-87 Heartbeat verified (${res.sigLen} B signature, valid=${res.valid}). Timer reset to ${vault.heartbeatIntervalSec}s.`,
    );
  }

  function handleFastForwardTimeout() {
    if (vault.claimed) return;
    setVault((prev) => ({ ...prev, elapsedSec: prev.heartbeatIntervalSec + 5 }));
    setLog(
      `Heartbeat timeout reached (${vault.heartbeatIntervalSec + 5}s elapsed). Guardians may now submit ML-DSA-87 approvals to 0x0a01.`,
    );
  }

  function handleGuardianApprove(index: number) {
    if (vault.claimed) return;
    if (!expired) {
      setLog("BLOCKED: HEARTBEAT_ACTIVE — Guardians cannot sign inheritance claim before timeout.");
      return;
    }
    const target = vault.guardians[index];
    const sigRes = signGuardianApprovalPq(target, vault.beneficiaryEvm, vault.claimNonce);
    setVault((prev) => ({
      ...prev,
      guardians: prev.guardians.map((g, i) =>
        i === index ? { ...g, approved: sigRes.valid, lastSigHex: sigRes.sigHex } : g,
      ),
    }));
    setLog(
      `${target.name} signed ML-DSA-87 approval (${sigRes.sigLen} B, precompile 0x0a01 verified).`,
    );
  }

  function handleClaimInheritance() {
    if (vault.claimed) return;
    if (!expired) {
      setLog("REVERTED: HEARTBEAT_ACTIVE — Owner heartbeat is still within window.");
      return;
    }
    if (approvals < vault.threshold) {
      setLog(
        `REVERTED: INSUFFICIENT_GUARDIANS — Need ${vault.threshold} ML-DSA-87 approvals, got ${approvals}.`,
      );
      return;
    }
    setVault((prev) => ({ ...prev, claimed: true, balanceQor: 0 }));
    setLog(
      `InheritanceClaimed! Transferred 25.00 QOR to beneficiary ${vault.beneficiaryEvm} with ${approvals}/${vault.guardians.length} PQC guardian signatures.`,
    );
  }

  function handleReset() {
    setVault(createInitialVaultState());
    setLog("Created fresh QoreHeirVault instance with new ML-DSA-87 owner & guardian keys.");
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <div className="crest">QH</div>
          <div>
            <h1>QoreHeir</h1>
            <p className="sub">
              Post-Quantum Dead-Man&apos;s Switch &amp; Multi-Guardian Inheritance Vault · Precompiles{" "}
              <code>0x0a01</code> / <code>0x0a02</code>
            </p>
          </div>
        </div>
        <button className="btn-outline" onClick={handleReset}>
          New Vault Instance
        </button>
      </header>

      <section
        className={`status-banner ${
          vault.claimed ? "state-claimed" : expired ? "state-expired" : "state-alive"
        }`}
      >
        <div>
          <strong>
            VAULT STATE:{" "}
            {vault.claimed
              ? "INHERITANCE CLAIMED (SETTLED)"
              : expired
                ? "HEARTBEAT EXPIRED — CLAIMABLE BY GUARDIANS"
                : `HEARTBEAT ACTIVE (${remaining}s REMAINING)`}
          </strong>
          <div className="meta-line">
            Locked Balance: <strong>{vault.balanceQor.toFixed(2)} QOR</strong> · Threshold:{" "}
            <strong>
              {approvals} / {vault.threshold} Guardians
            </strong>{" "}
            · Nonce: <code>#{vault.claimNonce}</code>
          </div>
        </div>
        <div className="actions">
          <button className="btn-mint" onClick={handlePingHeartbeat}>
            Ping ML-DSA-87 Heartbeat
          </button>
          <button className="btn-amber" onClick={handleFastForwardTimeout}>
            Simulate Heartbeat Timeout
          </button>
          <button className="btn-coral" onClick={handleClaimInheritance}>
            Execute claimInheritance()
          </button>
        </div>
      </section>

      <div className="console-strip">{log}</div>

      <main className="grid">
        <section className="panel">
          <h2>Vault &amp; Precompile Binding</h2>
          <div className="kv">
            <div>
              <span>Owner (Bech32 / EVM)</span>
              <code>{vault.ownerBech32}</code>
            </div>
            <div>
              <span>Beneficiary EVM</span>
              <code>{vault.beneficiaryEvm}</code>
            </div>
            <div>
              <span>pqcVerify Precompile</span>
              <code>{PQC_VERIFY_PRECOMPILE}</code>
            </div>
            <div>
              <span>pqcKeyStatus Precompile</span>
              <code>{PQC_KEY_STATUS_PRECOMPILE}</code>
            </div>
          </div>
        </section>

        <section className="panel">
          <h2>M-of-N Quantum Guardians ({approvals}/{vault.threshold} Required)</h2>
          <div className="guardian-list">
            {vault.guardians.map((g, idx) => (
              <div className={`guardian-card ${g.approved ? "approved" : ""}`} key={g.evmAddress}>
                <div>
                  <strong>{g.name}</strong>
                  <div className="mono">{g.evmAddress}</div>
                  <div className="mono">
                    0x0a02 Key Status: {g.pqcRegistered ? "REGISTERED" : "MISSING"} ·{" "}
                    {g.approved ? `ML-DSA-87 Sig: ${g.lastSigHex}` : "Awaiting signature"}
                  </div>
                </div>
                <button
                  className={g.approved ? "btn-mint" : "btn-outline"}
                  onClick={() => handleGuardianApprove(idx)}
                >
                  {g.approved ? "Signed ✓" : "Sign PQC Approval"}
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
