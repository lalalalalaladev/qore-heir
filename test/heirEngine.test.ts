import { describe, expect, it } from "vitest";
import {
  createInitialVaultState,
  signGuardianApprovalPq,
  signHeartbeatPq,
} from "../src/heirEngine";

describe("QoreHeir ML-DSA-87 Heartbeat & Guardian Engine", () => {
  it("generates valid ML-DSA-87 heartbeat signature", () => {
    const state = createInitialVaultState();
    const res = signHeartbeatPq(state);
    expect(res.valid).toBe(true);
    expect(res.sigLen).toBe(4627);
  });

  it("generates valid ML-DSA-87 guardian approval signatures", () => {
    const state = createInitialVaultState();
    const g1 = signGuardianApprovalPq(state.guardians[0], state.beneficiaryEvm, state.claimNonce);
    const g2 = signGuardianApprovalPq(state.guardians[1], state.beneficiaryEvm, state.claimNonce);
    expect(g1.valid).toBe(true);
    expect(g2.valid).toBe(true);
    expect(g1.sigLen).toBe(4627);
  });
});
