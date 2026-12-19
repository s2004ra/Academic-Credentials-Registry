
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CredentialRegistry - Design and Registration", function () {
  let registry;
  let admin;
  let issuer;
  let graduate;
  let unauthorizedUser;

  const credentialHash = ethers.id("Graduate Certificate Data");
  const secondHash = ethers.id("Second Graduate Certificate");

  // Extract automatically generated Credential ID from event
  async function getCredentialId(tx) {
    const receipt = await tx.wait();

    for (const log of receipt.logs) {
      try {
        const parsed = registry.interface.parseLog(log);

        if (parsed && parsed.name === "CredentialIssued") {
          return parsed.args.credentialId;
        }
      } catch (error) {
        // Ignore logs from other contracts
      }
    }

    throw new Error("CredentialIssued event not found");
  }

  beforeEach(async function () {
    [admin, issuer, graduate, unauthorizedUser] =
      await ethers.getSigners();

    const Registry = await ethers.getContractFactory(
      "CredentialRegistry"
    );

    registry = await Registry.deploy();
    await registry.waitForDeployment();

    await registry.connect(admin).authorizeIssuer(issuer.address);
  });

  // Test 1: Initial administrator
  it("Should set the deployer as the first administrator", async function () {
    expect(await registry.universityAdmins(admin.address)).to.equal(true);
    expect(await registry.adminCount()).to.equal(1);
  });

  // Test 2: Authorized issuer registration
  it("Should allow an authorized issuer to register a credential", async function () {
    const tx = await registry.connect(issuer).registerCredential(
      credentialHash
    );

    const credentialId = await getCredentialId(tx);
    const credential = await registry.credentials(credentialId);

    expect(credential.credentialHash).to.equal(credentialHash);
    expect(credential.issuer).to.equal(issuer.address);
    expect(credential.status).to.equal(1);
  });

  // Test 3: Unauthorized user rejection
  it("Should reject registration by an unauthorized user", async function () {
    await expect(
      registry.connect(unauthorizedUser).registerCredential(
        credentialHash
      )
    ).to.be.revertedWithCustomError(registry, "NotIssuer");
  });

  // Test 4: Reject zero credential hash
  it("Should reject a zero credential hash", async function () {
    await expect(
      registry.connect(issuer).registerCredential(ethers.ZeroHash)
    ).to.be.revertedWithCustomError(registry, "InvalidHash");
  });

  // Test 5: Prevent duplicate credential hashes
  it("Should reject duplicate credential registration", async function () {
    await registry.connect(issuer).registerCredential(credentialHash);

    await expect(
      registry.connect(issuer).registerCredential(credentialHash)
    ).to.be.revertedWithCustomError(registry, "CredentialAlreadyExists");
  });

  // Test 6: Check CredentialIssued event
  it("Should emit CredentialIssued event with the generated ID", async function () {
    const tx = await registry.connect(issuer).registerCredential(
      credentialHash
    );

    const receipt = await tx.wait();
    const credentialId = await getCredentialId(tx);

    await expect(tx)
      .to.emit(registry, "CredentialIssued")
      .withArgs(credentialId, issuer.address);
  });

  // Test 7: Check issuance timestamp
  it("Should store the issue date", async function () {
    const tx = await registry.connect(issuer).registerCredential(
      credentialHash
    );

    const receipt = await tx.wait();
    const block = await ethers.provider.getBlock(receipt.blockNumber);
    const credentialId = await getCredentialId(tx);
    const credential = await registry.credentials(credentialId);

    expect(credential.issueDate).to.equal(block.timestamp);
  });

  // Test 8: Different credentials receive different IDs
  it("Should generate unique IDs for different credentials", async function () {
    const firstTx = await registry.connect(issuer).registerCredential(
      credentialHash
    );

    const firstId = await getCredentialId(firstTx);

    const secondTx = await registry.connect(issuer).registerCredential(
      secondHash
    );

    const secondId = await getCredentialId(secondTx);

    expect(firstId).to.not.equal(secondId);

    const first = await registry.credentials(firstId);
    const second = await registry.credentials(secondId);

    expect(first.credentialHash).to.equal(credentialHash);
    expect(second.credentialHash).to.equal(secondHash);
  });

  // Test 9: Another authorized issuer
  it("Should allow another authorized issuer to register a credential", async function () {
    await registry.connect(admin).authorizeIssuer(graduate.address);

    const tx = await registry.connect(graduate).registerCredential(
      credentialHash
    );

    const credentialId = await getCredentialId(tx);
    const credential = await registry.credentials(credentialId);

    expect(credential.issuer).to.equal(graduate.address);
    expect(credential.status).to.equal(1);
  });
    // Test 10: Default state of an unregistered credential
  it("Should return NotIssued for an unregistered credential", async function () {
    const credential = await registry.credentials(ethers.ZeroHash);

    expect(credential.status).to.equal(0n);
    expect(credential.credentialHash).to.equal(ethers.ZeroHash);
    expect(credential.issuer).to.equal(ethers.ZeroAddress);
    expect(credential.issueDate).to.equal(0n);
  });
});





