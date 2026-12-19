
const hre = require("hardhat");

async function main() {
  const contractAddress =
    "0xAE69238fAe363C4f08cd691c7763a84430C705f6";

  const [signer] = await hre.ethers.getSigners();

  const registry = await hre.ethers.getContractAt(
    "CredentialRegistry",
    contractAddress,
    signer
  );

  console.log("Wallet:", signer.address);

  // Transaction 1: Authorize issuer
  const issuerTx = await registry.authorizeIssuer(signer.address);
  await issuerTx.wait();
  console.log("1. authorizeIssuer:", issuerTx.hash);

  // Transaction 2: Register credential
  const credentialHash = hre.ethers.keccak256(
    hre.ethers.toUtf8Bytes("Ahad Academic Credential 001")
  );

  const registerTx = await registry.registerCredential(credentialHash);
  const registerReceipt = await registerTx.wait();
  console.log("2. registerCredential:", registerTx.hash);

  const event = registerReceipt.logs
    .map((log) => {
      try {
        return registry.interface.parseLog(log);
      } catch {
        return null;
      }
    })
    .find((item) => item && item.name === "CredentialIssued");

  const credentialId = event.args.credentialId;

  console.log("Credential ID:", credentialId);

  // Transaction 3: Revoke credential
  const revokeTx = await registry.revokeCredential(credentialId);
  await revokeTx.wait();
  console.log("3. revokeCredential:", revokeTx.hash);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
