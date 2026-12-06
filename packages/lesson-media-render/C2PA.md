# C2PA signing for lesson-video renditions

The Linux amd64 render image installs `c2patool` v0.29.0 from the first-party release. The Docker build verifies the published SHA-256 before extracting the executable. The release tag is unsigned and no GitHub artifact attestation was available at verification time. The final image copies only the binary. [Release metadata](https://github.com/contentauth/c2patool/releases/tag/v0.29.0)

The worker needs three mounted PEM files from the reviewed environment configuration. The signing certificate file starts with the end-entity certificate and includes any issuing intermediates. The private key is the matching ES256 key. The trust bundle contains the reviewed CA certificates. The renderer refuses missing or malformed credentials and checks the signer against the exact configured leaf.

| Worker variable | Mounted file |
| --- | --- |
| `AIVO_EXPLAINER_C2PA_CERTIFICATE_PATH` | C2PA signing certificate chain |
| `AIVO_EXPLAINER_C2PA_PRIVATE_KEY_PATH` | ES256 private key |
| `AIVO_EXPLAINER_C2PA_TRUST_ANCHORS_PATH` | Trusted CA certificate bundle |
| `AIVO_EXPLAINER_C2PA_TOOL_PATH` | Optional binary path override for an installation of the pinned CLI |

The two video renditions are signed after encoding and before checksums, quality checks and upload. The CLI validates an embedded, trusted claim and its BMFF content hash against the local certificate bundle. The renderer checks the signing leaf and records SHA-256 over the exact embedded manifest store. The C2PA assertion declares the MP4 as a composite including generative AI. Signing is offline and records no timestamp-authority claim. The worker falls back to slideshow on any mixed-render or signing error. [C2PA tool usage](https://github.com/contentauth/c2patool/blob/v0.29.0/docs/usage.md) [IPTC source vocabulary](https://cv.iptc.org/newscodes/digitalsourcetype/)

Synthetic smoke tests can use purpose-built nonproduction certificates. Provisioning the production signing chain and demonstrating trust with the approved certificate and client remain release tasks.
