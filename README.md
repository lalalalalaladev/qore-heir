# QoreHeir

**Post-Quantum Dead-Man's Switch & Multi-Guardian Inheritance Vault** on QoreChain EVM.

## Architecture
- **Smart Contract (`contracts/QoreHeirVault.sol`)**: Holds QOR inheritance funds, enforces a configurable `heartbeatInterval`, and integrates QoreChain's native EVM precompiles:
  - `0x0000000000000000000000000000000000000a01` (`pqcVerify`) for ML-DSA-87 heartbeat & guardian claim verification
  - `0x0000000000000000000000000000000000000a02` (`pqcKeyStatus`) for checking guardian PQC registration status
- **Security Audit**: See [docs/AUDIT.md](./docs/AUDIT.md).

## Quickstart
```bash
npm install
npm run test:sol
npm test
npm run build
npm run dev
```

## Author & Testnet Identity
- **GitHub**: `@lalalalalaladev`
- **QoreChain Testnet Wallet**: `qor147w6st206ypnr39ggxmduqc62pzn3mq8tzt0c6`

## License
MIT
