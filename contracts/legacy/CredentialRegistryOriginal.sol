
// NOTE: Unoptimized reference version used ONLY for gas comparison and differential testing.
// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract CredentialRegistryOriginal {

    // 1. Credential status
    enum CredentialStatus {
        NotIssued,
        Active,
        Revoked
    }

    // 2. Credential data structure
    struct Credential {
        bytes32 credentialHash;
        address issuer;
        uint256 issueDate;
        CredentialStatus status;
    }

    // 3. State variables
    mapping(bytes32 => Credential) public credentials;
    mapping(address => bool) public authorizedIssuers;
    mapping(address => bool) public universityAdmins;
    mapping(bytes32 => bool) public registeredCredentialHashes;
    
    uint256 public adminCount;
    uint256 public nextCredentialId = 1;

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
        require(
            universityAdmins[msg.sender],
            "Only university admin"
        );
        _;
    }

    modifier onlyIssuer() {
        require(
            authorizedIssuers[msg.sender],
            "Only authorized issuer"
        );
        _;
    }

    // 6. Constructor
    constructor() {
        universityAdmins[msg.sender] = true;
        adminCount = 1;

        emit AdminAdded(msg.sender);
    }

    // 7. Add a university administrator
    function addAdministrator(address admin)
        external
        onlyAdmin
    {
        require(admin != address(0), "Invalid admin address");
        require(!universityAdmins[admin], "Already an admin");

        universityAdmins[admin] = true;
        adminCount++;

        emit AdminAdded(admin);
    }

    // 8. Remove a university administrator
    function removeAdministrator(address admin)
        external
        onlyAdmin
    {
        require(universityAdmins[admin], "Not an admin");
        require(adminCount > 1, "Cannot remove last admin");

        universityAdmins[admin] = false;
        adminCount--;

        emit AdminRemoved(admin);
    }

    // 9. Authorize a credential issuer
    function authorizeIssuer(address issuer)
        external
        onlyAdmin
    {
        require(issuer != address(0), "Invalid issuer address");
        require(!authorizedIssuers[issuer], "Issuer already authorized");

        authorizedIssuers[issuer] = true;

        emit IssuerAuthorized(issuer);
    }

    // 10. Remove an authorized issuer
    function removeIssuer(address issuer)
        external
        onlyAdmin
    {
        require(authorizedIssuers[issuer], "Issuer not authorized");

        authorizedIssuers[issuer] = false;

        emit IssuerRemoved(issuer);
    }

    // 11. Register a new academic credential
    
function registerCredential(bytes32 credentialHash)
    external
    onlyIssuer
    returns (bytes32 credentialId)
{
    require(
        credentialHash != bytes32(0),
        "Invalid credential hash"
    );

    require(
        !registeredCredentialHashes[credentialHash],
        "Credential already exists"
    );

    credentialId = bytes32(nextCredentialId);
    nextCredentialId++;

    registeredCredentialHashes[credentialHash] = true;

    credentials[credentialId] = Credential({
        credentialHash: credentialHash,
        issuer: msg.sender,
        issueDate: block.timestamp,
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

        // Check if the credential exists
        if (credential.status == CredentialStatus.NotIssued) {
            return false;
        }

        // Check if the credential hash matches
        if (credential.credentialHash != credentialHash) {
            return false;
        }

        // Check if the credential is active
        if (credential.status != CredentialStatus.Active) {
            return false;
        }

        return true;
    }
   // 13. Revoke an academic credential
    function revokeCredential(bytes32 credentialId)
        external
        onlyAdmin
    {
        require(
            credentials[credentialId].status !=
                CredentialStatus.NotIssued,
            "Credential does not exist"
        );

        require(
            credentials[credentialId].status ==
                CredentialStatus.Active,
            "Credential is not active"
        );

        credentials[credentialId].status =
            CredentialStatus.Revoked;

        emit CredentialRevoked(
            credentialId,
            msg.sender
        );
    }
}
