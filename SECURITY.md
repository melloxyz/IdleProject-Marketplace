# Security

Report suspected vulnerabilities privately through this repository's Security tab if private reporting is enabled, or contact the maintainer privately via the IdleProject project. Do not include game credentials, tokens, private keys or player profiles. Provide affected extension ID, version, digest and a minimal synthetic reproduction.

The catalog is authenticated by an independent application-pinned Ed25519 public root and short-lived delegated publication keys. Package hashes bind exact bytes. Revocations are retained even after removal from a later catalog. Production activation requires a reviewed root custody, rotation and recovery procedure. GitHub attestations supplement, not replace, catalog signatures. No private key is stored in this repository or in Actions.
