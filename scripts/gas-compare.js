// Side-by-side gas comparison: original contract vs optimized contract.
// Usage: npm run gas   (or: npx hardhat run scripts/gas-compare.js)
//
// NOTE: both contracts are compiled with the settings in hardhat.config.js
// (optimizer enabled). The "before" figures in gas/gas-before.txt were taken with
// the optimizer disabled on the original contract (original baseline).
const { ethers } = require("hardhat");

async function measure(name) {
  const [admin, issuer, other] = await ethers.getSigners();
  const factory = await ethers.getContractFactory(name);
  const c = await factory.deploy();
  const deployReceipt = await c.deploymentTransaction().wait();
  const code = await ethers.provider.getCode(await c.getAddress());
  const gas = async (tx) => (await (await tx).wait()).gasUsed;

  const r = {};
  r["Deployment"] = deployReceipt.gasUsed;
  r["Runtime bytecode (bytes)"] = BigInt((code.length - 2) / 2);
  r["addAdministrator()"] = await gas(c.addAdministrator(other.address));
  r["authorizeIssuer()"] = await gas(c.authorizeIssuer(issuer.address));

  const hash = ethers.id("gas-compare-credential");
  const reg = await (await c.connect(issuer).registerCredential(hash)).wait();
  r["registerCredential()"] = reg.gasUsed;
  const id = c.interface.parseLog(reg.logs[0]).args.credentialId;

  r["verifyCredential() (estimateGas)"] = await c.verifyCredential.estimateGas(id, hash);
  r["revokeCredential()"] = await gas(c.revokeCredential(id));
  r["removeAdministrator()"] = await gas(c.removeAdministrator(other.address));
  r["removeIssuer()"] = await gas(c.removeIssuer(issuer.address));
  return r;
}

async function main() {
  const before = await measure("CredentialRegistryOriginal");
  const after = await measure("CredentialRegistry");

  const fmt = (n) => n.toLocaleString("en-US");
  console.log(
    "Item".padEnd(36) + "Before".padStart(12) + "After".padStart(12) +
    "Saved".padStart(12) + "  %"
  );
  console.log("-".repeat(80));
  for (const key of Object.keys(before)) {
    const b = before[key], a = after[key];
    const saved = b - a;
    const pct = (Number(saved) * 100 / Number(b)).toFixed(1);
    console.log(
      key.padEnd(36) + fmt(b).padStart(12) + fmt(a).padStart(12) +
      fmt(saved).padStart(12) + "  " + pct + "%"
    );
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
