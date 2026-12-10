# Signed catalog

Production catalog: revision 2, delegation epoch 1, two reviewed immutable releases. The application consumes signed-v1.json only against its separately pinned Ed25519 root. The public root DER is provided for independent verification, never as a network trust anchor. Root fingerprint (SHA-256): dc638fa1c6e12b9f0038e89cea189fb8b881d192520fad2a5a8c3cdc76af351b.

The catalog expires on 2026-12-15 at 23:59:01 UTC (20:59:01 BRT). Revision 2 renews validity only; package descriptors, revocations, and the original delegation remain unchanged. Renewal must preserve signed history and use the delegated publication key before expiry; expired catalogs fail closed. Do not store private keys or passphrases here. See docs/PUBLICATION.md.
