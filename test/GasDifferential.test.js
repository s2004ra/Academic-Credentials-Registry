const { expect } = require("chai");
const { ethers } = require("hardhat");

// Differential test: the optimized CredentialRegistry must behave exactly like
// the original (unoptimized) version for the same sequence of operations.
describe("Gas optimization - differential test (original vs optimized)", function () {
  let original, optimized;
  let signers;

  // Deterministic pseudo-random generator so the test is reproducible
  function makeRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 0x100000000;
    };
  }

  // Run the same call on both contracts and return [okOriginal, okOptimized]
  async function both(fn) {
    const run = async (c) => {
      try {
        await (await fn(c)).wait();
        return true;
      } catch (e) {
        return false;
      }
    };
    return [await run(original), await run(optimized)];
  }

  async function assertSameState(ids, hashes) {
    expect(await optimized.adminCount()).to.equal(await original.adminCount());
    expect(await optimized.nextCredentialId()).to.equal(
      await original.nextCredentialId()
    );

    for (const s of signers) {
      expect(await optimized.universityAdmins(s.address)).to.equal(
        await original.universityAdmins(s.address)
      );
      expect(await optimized.authorizedIssuers(s.address)).to.equal(
        await original.authorizedIssuers(s.address)
      );
    }

    for (const id of ids) {
      const a = await original.credentials(id);
      const b = await optimized.credentials(id);
      expect(b.credentialHash).to.equal(a.credentialHash);
      expect(b.issuer).to.equal(a.issuer);
      // Each contract is called in its own block, so timestamps differ by a few
      // seconds; both must be zero (not issued) or very close to each other.
      expect(b.issueDate === 0n).to.equal(a.issueDate === 0n);
      const drift = a.issueDate > b.issueDate ? a.issueDate - b.issueDate : b.issueDate - a.issueDate;
      expect(drift <= 5n, "issueDate drift " + drift).to.equal(true);
      expect(b.status).to.equal(a.status);

      for (const h of hashes) {
        expect(await optimized.verifyCredential(id, h)).to.equal(
          await original.verifyCredential(id, h)
        );
      }
    }

    for (const h of hashes) {
      expect(await optimized.registeredCredentialHashes(h)).to.equal(
        await original.registeredCredentialHashes(h)
      );
    }
  }

  beforeEach(async function () {
    signers = (await ethers.getSigners()).slice(0, 6);

    original = await (
      await ethers.getContractFactory("CredentialRegistryOriginal")
    ).deploy();
    optimized = await (
      await ethers.getContractFactory("CredentialRegistry")
    ).deploy();
  });

  it("Should behave identically over a long random sequence of operations", async function () {
    this.timeout(120000);

    const rng = makeRng(433);
    const pick = (arr) => arr[Math.floor(rng() * arr.length)];
    const hashes = [ethers.ZeroHash];
    for (let i = 0; i < 6; i++) hashes.push(ethers.id("credential-" + i));
    const ids = [ethers.ZeroHash];
    for (let i = 1; i <= 8; i++) ids.push(ethers.zeroPadValue(ethers.toBeHex(i), 32));

    let successes = 0;

    for (let step = 0; step < 200; step++) {
      // Mostly use the deployer (admin) so state-changing paths are reached,
      // but sometimes a random account to exercise the access-control reverts
      const caller = rng() < 0.6 ? signers[0] : pick(signers);
      const target = rng() < 0.1 ? { address: ethers.ZeroAddress } : pick(signers.slice(1));
      const op = Math.floor(rng() * 6);
      let results;

      if (op === 0) {
        results = await both((c) => c.connect(caller).addAdministrator(target.address));
      } else if (op === 1) {
        results = await both((c) => c.connect(caller).removeAdministrator(target.address));
      } else if (op === 2) {
        results = await both((c) => c.connect(caller).authorizeIssuer(target.address));
      } else if (op === 3) {
        results = await both((c) => c.connect(caller).removeIssuer(target.address));
      } else if (op === 4) {
        const h = pick(hashes);
        results = await both((c) => c.connect(caller).registerCredential(h));
      } else {
        const id = pick(ids);
        results = await both((c) => c.connect(caller).revokeCredential(id));
      }

      // Same success / revert outcome on both contracts
      expect(results[1], "step " + step + " op " + op).to.equal(results[0]);
      if (results[0]) successes++;

      if (step % 10 === 9) {
        await assertSameState(ids, hashes);
      }
    }

    await assertSameState(ids, hashes);
    // Make sure the random run actually exercised state-changing paths
    expect(successes).to.be.greaterThan(20);
  });

  it("Should produce identical results for the full credential lifecycle", async function () {
    const [admin, issuer] = signers;
    const h = ethers.id("lifecycle");
    const id = ethers.zeroPadValue(ethers.toBeHex(1), 32);

    for (const c of [original, optimized]) {
      await c.authorizeIssuer(issuer.address);
      await c.connect(issuer).registerCredential(h);
    }
    expect(await optimized.verifyCredential(id, h)).to.equal(true);
    expect(await original.verifyCredential(id, h)).to.equal(true);

    for (const c of [original, optimized]) await c.revokeCredential(id);
    expect(await optimized.verifyCredential(id, h)).to.equal(false);
    expect(await original.verifyCredential(id, h)).to.equal(false);

    await assertSameState([id], [h]);
  });

  it("Should emit the same events with the same arguments", async function () {
    const [admin, issuer] = signers;
    const h = ethers.id("events");
    const id = ethers.zeroPadValue(ethers.toBeHex(1), 32);

    for (const c of [original, optimized]) {
      await expect(c.authorizeIssuer(issuer.address))
        .to.emit(c, "IssuerAuthorized").withArgs(issuer.address);
      await expect(c.connect(issuer).registerCredential(h))
        .to.emit(c, "CredentialIssued").withArgs(id, issuer.address);
      await expect(c.revokeCredential(id))
        .to.emit(c, "CredentialRevoked").withArgs(id, admin.address);
    }
  });
});
