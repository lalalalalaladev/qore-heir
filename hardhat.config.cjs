require("@nomicfoundation/hardhat-toolbox");

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
  solidity: "0.8.24",
  networks: {
    qoreTestnet: {
      url: "https://evm-testnet.qore.host",
      chainId: 9012,
    },
  },
};
