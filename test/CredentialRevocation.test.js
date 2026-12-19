const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("CredentialRegistry - Revocation and Access Control", function () {

    let registry;
    let admin;
    let issuer;
    let unauthorizedUser;
    let credentialHash;
    let credentialId;

    beforeEach(async function () {

        [admin, issuer, unauthorizedUser] =
            await ethers.getSigners();

        const Registry =
            await ethers.getContractFactory("CredentialRegistry");

        registry = await Registry.deploy();
        await registry.waitForDeployment();

        await registry.connect(admin)
            .authorizeIssuer(issuer.address);

        credentialHash =
            ethers.id("Revocation Test Certificate");

        credentialId = ethers.toBeHex(1, 32);

        await registry.connect(issuer)
            .registerCredential(credentialHash);
    });

    // Test 1: Successful revocation
    it("Should allow an admin to revoke an active credential",
        async function () {

        await expect(
            registry.connect(admin)
                .revokeCredential(credentialId)
        )
            .to.emit(registry, "CredentialRevoked")
            .withArgs(credentialId, admin.address);

        const credential =
            await registry.credentials(credentialId);

        expect(credential.status).to.equal(2n);

        expect(credential.credentialHash)
            .to.equal(credentialHash);

        expect(credential.issuer)
            .to.equal(issuer.address);

        expect(
            await registry.verifyCredential(
                credentialId,
                credentialHash
            )
        ).to.equal(false);
    });

    // Test 2: Unauthorized revocation
    it("Should reject revocation by unauthorized users",
        async function () {

        await expect(
            registry.connect(unauthorizedUser)
                .revokeCredential(credentialId)
        ).to.be.revertedWithCustomError(registry, "NotAdmin");

        await expect(
            registry.connect(issuer)
                .revokeCredential(credentialId)
        ).to.be.revertedWithCustomError(registry, "NotAdmin");

        const credential =
            await registry.credentials(credentialId);

        expect(credential.status).to.equal(1n);
    });

    // Test 3: Non-existent credential
    it("Should reject revocation of a non-existent credential",
        async function () {

        const invalidId = ethers.toBeHex(999, 32);

        await expect(
            registry.connect(admin)
                .revokeCredential(invalidId)
        ).to.be.revertedWithCustomError(registry, "CredentialDoesNotExist");
    });

    // Test 4: Repeated revocation
    it("Should reject revocation of an already revoked credential",
        async function () {

        await registry.connect(admin)
            .revokeCredential(credentialId);

        await expect(
            registry.connect(admin)
                .revokeCredential(credentialId)
        ).to.be.revertedWithCustomError(registry, "CredentialNotActive");
    });

});