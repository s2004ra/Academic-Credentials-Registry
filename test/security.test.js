const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CredentialRegistry - Security", function () {
  let registry, admin, other, user;
  const hash = ethers.id("Security Test Certificate");
  const id = ethers.toBeHex(1, 32);

  beforeEach(async function () {
    [admin, other, user] = await ethers.getSigners();
    const Registry = await ethers.getContractFactory("CredentialRegistry");
    registry = await Registry.deploy();
    await registry.waitForDeployment();
  });

  it("Should add an administrator", async function () {
    await registry.addAdministrator(other.address);
    expect(await registry.universityAdmins(other.address)).to.equal(true);
    expect(await registry.adminCount()).to.equal(2);
  });

  it("Should reject invalid admin additions", async function () {
    await expect(registry.addAdministrator(ethers.ZeroAddress))
      .to.be.revertedWithCustomError(registry, "InvalidAdminAddress");
    await expect(registry.addAdministrator(admin.address))
      .to.be.revertedWithCustomError(registry, "AlreadyAdmin");
    await expect(registry.connect(user).addAdministrator(user.address))
      .to.be.revertedWithCustomError(registry, "NotAdmin");
  });

  it("Should remove an administrator", async function () {
    await registry.addAdministrator(other.address);
    await registry.removeAdministrator(other.address);
    expect(await registry.universityAdmins(other.address)).to.equal(false);
    expect(await registry.adminCount()).to.equal(1);
  });

  it("Should reject invalid admin removals", async function () {
    await expect(registry.removeAdministrator(other.address))
      .to.be.revertedWithCustomError(registry, "NotAnAdmin");
    await expect(registry.removeAdministrator(admin.address))
      .to.be.revertedWithCustomError(registry, "CannotRemoveLastAdmin");
    await expect(registry.connect(user).removeAdministrator(admin.address))
      .to.be.revertedWithCustomError(registry, "NotAdmin");
  });

  it("Should reject invalid issuer authorizations", async function () {
    await expect(registry.authorizeIssuer(ethers.ZeroAddress))
      .to.be.revertedWithCustomError(registry, "InvalidIssuerAddress");
    await registry.authorizeIssuer(other.address);
    await expect(registry.authorizeIssuer(other.address))
      .to.be.revertedWithCustomError(registry, "IssuerAlreadyAuthorized");
    await expect(registry.connect(user).authorizeIssuer(user.address))
      .to.be.revertedWithCustomError(registry, "NotAdmin");
  });

  it("Should block a removed issuer from registering", async function () {
    await registry.authorizeIssuer(other.address);
    await registry.removeIssuer(other.address);
    await expect(registry.connect(other).registerCredential(hash))
      .to.be.revertedWithCustomError(registry, "NotIssuer");
  });

  it("Should reject invalid issuer removals", async function () {
    await expect(registry.removeIssuer(other.address))
      .to.be.revertedWithCustomError(registry, "IssuerNotAuthorized");
    await expect(registry.connect(user).removeIssuer(other.address))
      .to.be.revertedWithCustomError(registry, "NotAdmin");
  });

  it("Should keep credentials valid after issuer removal", async function () {
    await registry.authorizeIssuer(other.address);
    await registry.connect(other).registerCredential(hash);
    await registry.removeIssuer(other.address);
    expect(await registry.verifyCredential(id, hash)).to.equal(true);
  });

  it("Should reject a zero hash for a missing credential", async function () {
    expect(await registry.verifyCredential(id, ethers.ZeroHash))
      .to.equal(false);
  });
});