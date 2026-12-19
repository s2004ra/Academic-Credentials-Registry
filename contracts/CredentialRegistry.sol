// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract CredentialRegistry {

    // Custom errors (cheaper than revert strings)
    error NotAdmin();
    error NotIssuer();
    error InvalidAdminAddress();
    error AlreadyAdmin();
    error NotAnAdmin();
    error CannotRemoveLastAdmin();
    error InvalidIssuerAddress();
    error IssuerAlreadyAuthorized();
    error IssuerNotAuthorized();
    error InvalidHash();
    error CredentialAlreadyExists();
    error CredentialDoesNotExist();
    error CredentialNotActive();

    // 1. Credential status
    enum CredentialStatus {
        NotIssued,
        Active,
        Revoked
    }

    // 2. Credential data structure (packed into two storage slots)
    struct Credential {
        bytes32 credentialHash;      // slot 1
        address issuer;              // slot 2: 20 bytes
        uint48 issueDate;            // slot 2: 6 bytes
        CredentialStatus status;     // slot 2: 1 byte
    }

    // 3. State variables
    mapping(bytes32 => Credential) public credentials;
    mapping(address => bool) public authorizedIssuers;
    mapping(address => bool) public universityAdmins;
    mapping(bytes32 => bool) public registeredCredentialHashes;

    // Both counters share a single storage slot
    uint128 public adminCount;
    uint128 public nextCredentialId;

    // 4. Events
    event CredentialIssued(
        bytes32 indexed credentialId,
        address indexed issuer
    );

    event CredentialRevoked(
        bytes32 indexed credentialId,
        address indexed admin
    );

    event IssuerAuthorized(address indexed issuer);
    event IssuerRemoved(address indexed issuer);
    event AdminAdded(address indexed admin);
    event AdminRemoved(address indexed admin);

    // 5. Access control modifiers
    modifier onlyAdmin() {
        if (!universityAdmins[msg.sender]) revert NotAdmin();
        _;
    }

    modifier onlyIssuer() {
        if (!authorizedIssuers[msg.sender]) revert NotIssuer();
        _;
    }

    // 6. Constructor
    constructor() {
        universityAdmins[msg.sender] = true;
        adminCount = 1;
        nextCredentialId = 1;

        emit AdminAdded(msg.sender);
    }

    // 7. Add a university administrator
    function addAdministrator(address admin)
        external
        onlyAdmin
    {
        if (admin == address(0)) revert InvalidAdminAddress();
        if (universityAdmins[admin]) revert AlreadyAdmin();

        universityAdmins[admin] = true;
        unchecked { adminCount++; } // cannot realistically overflow uint128

        emit AdminAdded(admin);
    }

    // 8. Remove a university administrator
    function removeAdministrator(address admin)
        external
        onlyAdmin
    {
        if (!universityAdmins[admin]) revert NotAnAdmin();

        uint128 count = adminCount; // single SLOAD
        if (count <= 1) revert CannotRemoveLastAdmin();

        universityAdmins[admin] = false;
        unchecked { adminCount = count - 1; } // safe: count > 1

        emit AdminRemoved(admin);
    }

    // 9. Authorize a credential issuer
    function authorizeIssuer(address issuer)
        external
        onlyAdmin
    {
        if (issuer == address(0)) revert InvalidIssuerAddress();
        if (authorizedIssuers[issuer]) revert IssuerAlreadyAuthorized();

        authorizedIssuers[issuer] = true;

        emit IssuerAuthorized(issuer);
    }

    // 10. Remove an authorized issuer
    function removeIssuer(address issuer)
        external
        onlyAdmin
    {
        if (!authorizedIssuers[issuer]) revert IssuerNotAuthorized();

        authorizedIssuers[issuer] = false;

        emit IssuerRemoved(issuer);
    }

    // 11. Register a new academic credential
    function registerCredential(bytes32 credentialHash)
        external
        onlyIssuer
        returns (bytes32 credentialId)
    {
        if (credentialHash == bytes32(0)) revert InvalidHash();
        if (registeredCredentialHashes[credentialHash]) {
            revert CredentialAlreadyExists();
        }

        // Read the counter once, write it back once
        uint128 id = nextCredentialId;
        credentialId = bytes32(uint256(id));
        unchecked { nextCredentialId = id + 1; }

        registeredCredentialHashes[credentialHash] = true;

        credentials[credentialId] = Credential({
            credentialHash: credentialHash,
            issuer: msg.sender,
            issueDate: uint48(block.timestamp),
            status: CredentialStatus.Active
        });

        emit CredentialIssued(credentialId, msg.sender);
    }

    // 12. Verify an academic credential
    function verifyCredential(
        bytes32 credentialId,
        bytes32 credentialHash
    )
        external
        view
        returns (bool)
    {
        Credential storage credential = credentials[credentialId];

        // Single read of the status; the hash slot is read only if Active
        if (credential.status != CredentialStatus.Active) {
            return false;
        }

        return credential.credentialHash == credentialHash;
    }

    // 13. Revoke an academic credential
    function revokeCredential(bytes32 credentialId)
        external
        onlyAdmin
    {
        Credential storage credential = credentials[credentialId];
        CredentialStatus currentStatus = credential.status; // single SLOAD

        if (currentStatus == CredentialStatus.NotIssued) {
            revert CredentialDoesNotExist();
        }
        if (currentStatus != CredentialStatus.Active) {
            revert CredentialNotActive();
        }

        credential.status = CredentialStatus.Revoked;

        emit CredentialRevoked(credentialId, msg.sender);
    }
}
