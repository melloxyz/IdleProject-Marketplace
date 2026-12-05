# Signed catalog

The application consumes catalog/signed-v1.json only after root provisioning. The production file is intentionally absent. Do not add an unsigned placeholder, private key, or manually invented release IDs. Build the catalog from reviewed immutable release metadata and verify it against the pinned app parser before signing. See docs/PUBLICATION.md.
