# Contributing

Installing Steam Bridge in a game? Start with [Getting started](docs/getting-started.md).
This guide is for changing the library itself. For npm publication, follow
[Releasing Steam Bridge](RELEASING.md); for application packaging, use
[Packaging your game](docs/packaging.md).

Thanks for helping improve Steam Bridge. The project is intended to stay generic
and reusable for any Steamworks app, so examples and docs should use Valve's
SpaceWar sample App ID `480` unless a test explicitly needs another ID.

## Setup

Clone the repository and run the commands below from its root. You need Node,
Rust stable, and the supported target's native compiler/linker toolchain.
Read [AGENTS.md](AGENTS.md) for repository boundaries and
[the findings ledger](docs/research/test-findings-ledger.md) before expensive
or live experiments. Never commit SDK files, private runtime inputs, or raw
player evidence.

Use the pinned npm 12.2.3 with Node.js 22.22.2+ on 22.x, 24.15.0+ on
24.x, or 26+. These are build requirements for npm and the N-API CLI.
TypeScript 7 builds the package. The native binding manifest reads syntax and
parse diagnostics through the TypeScript 6 compatibility API.
Keep the [reviewed archives](vendor/glob-hardening.md#selection-and-verification)
in the checkout. Run `npm run check:build-npm` before installing. Older
resolvers can select incompatible majors or resolve an archive against a
nested caller. CI builds with Node.js 22.22.2 and separately installs the
packed package under the supported Node 18, 20, 22, and 24 runtime lines.

```sh
npm run check:build-npm
npm ci --engine-strict
npm run native:build
npm run build
```

Steamworks SDK files and redistributables are not committed to this repository.
Use the standard `steamworks-sys` SDK setup or set `STEAMWORKS_SDK_PATH` for
your local SDK location. The Release workflow copies the exact upstream
redistributables into the audited npm tarball; package consumers do not need a
separate SDK installation.

CI and Release use [the same Linux x64 build](.github/actions/build-linux-addon/action.yml).
To reproduce it, install Zig 0.14.1 and the Rust x86_64-unknown-linux-gnu target,
use Cargo's default target directory so the SDK library search sees the
build outputs, then run `bash scripts/build-linux-addon.sh` from the root. Zig
targets glibc 2.17 for the addon. On Linux x64, use GNU binutils and run
`node packages/steam-bridge/scripts/link-native.cjs --runtime-only --target x86_64-unknown-linux-gnu`
followed by `node scripts/verify-release-artifacts.cjs --target x86_64-unknown-linux-gnu`.
The verifier checks the addon and both SDK libraries for glibc requirements
above 2.31 before checking runtime dependencies. GNU `ldd -r` must finish
successfully. Only unresolved Node-API imports are expected outside Node.
Compatibility with the Steam runtime also depends on the host libraries
and needs separate live verification.

The project supports Apple Silicon macOS only (`aarch64-apple-darwin`). Intel
macOS is intentionally unsupported. Keep builds, prebuilds, docs, and examples
aligned with that target unless the support policy changes.

## Checks

Choose focused tests while developing; run the full gates before landing.
The library has no established lint command. `native:fmt` checks formatting
without rewriting source.

Run these before opening a pull request:

```sh
npm run check:platform
npm test
npm run native:fmt
npm run native:check
npm run api:check
```

`npm test` includes the Rust native unit tests and supplies the packaged Valve
runtime-library directory on Windows, Linux, and macOS. Do not replace that gate
with `cargo check`; `cargo check` cannot exercise resource cleanup or lifecycle
tests.

Use `npm run example:start` for the local Electron smoke harness, which defaults
to SpaceWar `480`. See its [runbook](examples/electron-basic/README.md) for
platform restrictions and exact-candidate proof. Use your own Steam app ID for app-specific
achievements, stats, inventory, UGC, and economy behavior.

Run `npm run package:smoke` for packaging/helper changes on a supported
test host. Native Windows has a known Unix-fixture limitation tracked as
`WIN-PACKAGE-SMOKE-HOST-001` in the ledger; do not repeatedly rerun that unchanged
failure or alter the machine merely to duplicate the full Linux CI lane.
`git diff --check` is required for every slice, including documentation.

The root build tooling selects a locally versioned `http-cache-semantics`
derivative to repair the verified stale-cache reuse defect without changing
the stable downloader API. It is not shipped in the runtime npm package.
See [the patch provenance and retirement conditions](vendor/http-cache-semantics/BRIDGE_PATCH.md).
The installed-source and downloader regressions are part of `npm test`; do not
replace them with a clean advisory-range report alone.

The matching-major build-only glob/minimatch derivatives use immutable
source-commit archive URLs with lockfile integrity. Their
[repair/provenance](vendor/glob-hardening.md) and actual-caller regressions
cover cancellation and bounded preprocessing without replacing legacy APIs.
They are not part of the published runtime. Keep the pinned build npm and
all source/archive/installed-byte checks when updating or retiring them.

## Repository map

| Area | Responsibility |
| --- | --- |
| `packages/steam-bridge/src` | Managed APIs and advanced TypeScript wrappers |
| `packages/steam-bridge/templates` | Renderer preload and macOS packaging templates |
| `packages/steam-bridge/bin` | Consumer-facing command-line tools |
| `crates/native` | Rust Steamworks and native presenter implementation |
| `tests`, `scripts` | Regression coverage, package audits and QA tooling |
| `examples` | Input demonstrations and the advanced Electron QA harness |
| `docs` | User guides and API coverage |
| `docs/research` | Continuity, dated evidence, architecture and rerun conditions |

Keep the root and npm-package READMEs equivalent, using repository-relative
links in the root and absolute GitHub links in the packaged copy. Keep public
guides free of product-specific names and private identifiers. Detailed QA
history belongs in the evidence docs, not the quick start.

## Contribution Notes

- Keep public JavaScript behavior covered by tests when practical.
- Keep app-specific names, IDs, URLs, and assets out of shared docs and
  examples.
- Do not commit Steamworks SDK redistributables or generated native build
  output.
- Keep the ordinary application API small and task-oriented. Reusable Steam,
  Electron, renderer-input, server, and packaging policy belongs in the
  corresponding managed facade; application code should not need native
  handles, raw IPC, controller model tables, or Steam callback bookkeeping.
- Preserve the advanced TypeScript and Rust APIs unless a deliberate breaking
  change has been approved. During a breaking major/minor API redesign, update
  the managed facade, migration guide, examples, export audit, and package
  smoke tests together rather than retaining accidental compatibility shims.
- Treat `steam-bridge/steamworks`, `steam-bridge/electron/advanced`,
  `steam-bridge/renderer/advanced`, `steam-bridge/server/advanced`, and
  `steam-bridge/electron-builder/advanced` as expert escape hatches, not the
  default shape shown to new users.

## Release Candidates, Publication, and Rollback

The Release workflow assembles and validates an exact cross-platform npm
tarball plus a Windows candidate whose example application stays unsigned. On
release tags it first signs only the project-owned native addon through Azure
Artifact Signing; branch runs are unsigned dry runs. Valve's upstream runtime
DLLs must retain their existing valid signatures and exact bytes. The workflow
does not publish npm bytes or create a GitHub Release, and a tag run remains a
candidate until its exact retained bundle passes the required live Windows
gates. Authenticode signing of an application that consumes Steam Bridge is a
separate distributor concern and is not an npm publication requirement.

`--require-publishable` is the tag candidate gate and deliberately runs
before live proof, so it must remain receipt-free. An actual `--publish` must
also receive `--live-proof-receipt <receipt.json>`, except on the
documentation-only route below, which validates the predecessor's retained
tarball, receipt and tag instead. Generate that sanitized
receipt only from the exact candidate's standalone actual-game consumer proof.
The generator requires all four exact cases (`standalone-startup`,
`standalone-window-transitions`, `standalone-steam-overlay`, and
`standalone-frame-pacing`), including one ordinary Friends-overlay activation.
It rejects a linked or mismatched consumer install, open DevTools, checkout or
subscription authorization, popup/child fallback, unexpected stderr, crashes, unhealthy
presentation, and incomplete manual checks. It fingerprints the candidate and
the installed consumer runtime again after the live run. The retired attached
matrix scripts intentionally fail and must never be substituted for this proof.
The workflow must not fabricate the post-live record or run `--publish`
automatically. See the Windows standalone release-proof section in
`examples/electron-basic/README.md` for the exact procedure.

The Linux x64 binary is CI-tested, while physical non-Deck Linux is tracked as
its own X11/Wayland qualification lane. A Deck Desktop receipt cannot satisfy
that lane. Do not label general Linux desktop physically green without a receipt
from a real non-Deck x64 host containing the distribution, window manager,
display server, GPU/driver, display-mode transitions, overlay transitions,
pacing, cleanup, and restoration evidence.

Before any live Windows candidate launch from a user-writable deployment root,
use the combined deployment helper. It performs source and staged fingerprints,
write protection, same-volume transactional activation, rollback retention,
active-package fingerprint and ACL audits, and Steam-process continuity under
one elevation prompt:

Both elevation and the protection subprocess keep the caller's PowerShell
edition and its existing execution policy. A policy rejection is a failed
deployment, not permission to select another runtime or add a policy override.

```powershell
.\scripts\windows-deploy-release-candidate.ps1 `
  -SourceDirectory C:\path\to\candidate `
  -ActiveDirectory C:\path\to\stable-package `
  -AuditManifest C:\path\to\package-audit.json `
  -EvidenceDirectory C:\path\to\new-deployment-evidence
```

Use a fresh evidence directory for every deployment. The helper never deletes a
prior or failed candidate: the previous active directory remains as the reported
rollback, and a post-activation failure restores it while preserving the failed
replacement beside it. The lower-level
`scripts/windows-protect-release-candidate.ps1 -Mode Apply` remains available
for an already deployed candidate, with `-EvidencePath` outside that candidate.
It removes inherited write access from the current interactive identity while
retaining read/execute access and SYSTEM/Administrators maintenance access,
adds inherited OWNER RIGHTS read-control-only access to suppress the owner's
implicit permission-changing right, resets descendants to inherit that
canonical ACL, rejects reparse points and running candidate processes, and
then audits the complete tree. Re-run
`-Mode Audit` and the exact content fingerprint after every live profile.
The current identity's root and descendant rules must be exactly read/execute,
with only the optional synchronization right accepted. Additional generic or
unknown permission bits are not canonical, even when the named write bits are absent.
Preserve and replace a mutated candidate; never delete, exclude, or baseline a
runtime file.
Launch protected live candidates only through the required Limited task; an
elevated process intentionally retains Administrators maintenance access.
An installer that already places immutable program bytes under a protected
system location may use audit mode to prove an equivalent boundary, but the
live release evidence still requires a successful sanitized protection record.
Current protection records use schema 2 and four canonical rules; historical
three-rule records do not prove owner-right suppression. The deployment helper
requires the typed schema2 owner-right, four-rule, zero-inherited-root and
valid-descendant fields,
not only successful-audit booleans. Live-proof schema8 and the publisher do not
consume ACL records: the separately retained current protection/Limited-launch
and namespace/image checks remain prerequisites, not receipt fields. The
frozen release tag's old protection helper is not upgraded by a source fix.
The ACL audit does not attest a stable parent namespace or loaded-image/module
identity; those remain
separate launch-binding checks. The self-test retains recovery handles only for
its own disposable text fixtures and must run non-elevated; those handles are
closed before fixture cleanup and are not part of a game-launch boundary.

GitHub Actions artifacts in this public repository are retained for 90 days;
GitHub permits at most 90 days for public repositories. After publication,
retain the exact `.tgz`, Windows bundle, audit JSON, native-load result, and
sanitized live-proof receipt together in the stable GitHub Release for the
protected `v<package-version>` tag, with the Windows PDB attached separately,
as described in [the release procedure](RELEASING.md#6-retain-and-verify-the-release). The audit and receipt JSON are not independently
signed, so their trusted workflow/release provenance is part of the evidence
boundary. See
[GitHub's repository Actions settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository).

Publication authority is an explicit maintainer decision and is not required
to build, retain, or live-test a candidate. The manual `Publish npm
candidate` workflow is the approved publication boundary. Invoke it at the
separately approved immutable publishing-tools tag, pin its full commit and
successful tag-push CI, and independently pin the candidate tag/full commit,
original successful tag-push `Release` run/attempt and candidate tag CI. Configure
the matching sanitized live-proof receipt with
`npm run release:configure-publish-proof -- --audit-manifest <audit.json>
--tarball <candidate.tgz> --receipt <receipt.json> --repo <owner/repo>`. Schema 8
binds the complete normal-directory Bridge install to the audited TGZ, with
exact package metadata and no arbitrary file exclusions. The configurator and
publisher independently inventory that TGZ; changed JavaScript/preloads, missing
or extra files and older receipts cannot satisfy this gate. Consumer Electron
provenance remains separate. The workflow verifies dispatch/workflow/checkout
identity before dependencies and verifies canonical workflow IDs/paths,
repository, tag, full commit, event, success and attempts separately for both
epochs. It rechecks tag/run bindings before publication, binds the audit to the
candidate's pinned commit/tag, downloads the original run's canonical artifact
and revalidates its tarball,
retained Windows bundle, audit, and receipt, and publishes only the privately
copied verified tarball. It runs in the tag-restricted `npm-production`
environment with OIDC permission, a required deployment approval, and
provenance enabled. The tooling tag must be allowed by the existing protected
environment policy. Follow the complete dispatch command in
[the release procedure](RELEASING.md#5-publish-the-exact-audited-npm-tarball).
Creating a tooling tag, changing allowed refs/trusted-publisher settings or
dispatching publication requires separate explicit approval; a workflow repair
does not grant it. npm provenance identifies the publishing-tooling source,
while the original candidate Release/audit and retained publication epoch proof
identify the independently frozen build source. Never override GitHub identity
variables or present those two commits as the same source.

Delete `STEAM_BRIDGE_WINDOWS_LIVE_PROOF_GZIP_BASE64` from the environment after
the publish completes. A stale receipt cannot validate a later candidate, but
the environment should not retain release-scoped inputs.

A documentation-only patch may reuse the immediately preceding stable
release's retained Windows proof by passing
`previous_release_tag=v<previous-version>` to the publish workflow. This path
is fail-closed: the publisher validates the prior release receipt against its
exact tarball, requires a higher stable patch in the same major/minor line, and
compares the extracted npm packages. The published file
inventory, package metadata other than `version`, and every code, helper,
template, native addon, and runtime-library byte must be identical.
`README.md` must change and the version must be a higher patch; nothing else
may differ. Any other change requires a new
live-proof receipt bound to the exact candidate.

npm trusted publishing can be configured only after a package already exists.
For the first publication, configure a short-lived, explicitly approved npm
bootstrap token as the `npm-production` environment secret `NPM_TOKEN`; do not
put it in repository variables, files, commands, or logs. After the package
exists, configure its npm trusted publisher for this repository, workflow file
`publish.yml`, environment `npm-production`, and `npm publish` permission, then
delete `NPM_TOKEN`. An authenticated maintainer can configure and verify the
relationship without placing a token in a command:

```sh
npm trust github steam-bridge \
  --file publish.yml \
  --repo <owner/repo> \
  --env npm-production \
  --allow-publish \
  --yes
npm trust list steam-bridge --json
```

After the relationship is verified, revoke the first-publish token by its ID
from `npm token list --json`, verify that it is absent, and keep both
`NPM_TOKEN` and `NODE_AUTH_TOKEN` out of `publish.yml` and the GitHub
environment. Trusted publishing requires npm `11.5.1` or newer and Node
`22.14.0` or newer. The workflow uses Node 24 and npm 12.2.3. npm
documents [the trusted-publisher bootstrap constraint](https://docs.npmjs.com/cli/v11/commands/npm-trust/),
[trusted publishing](https://docs.npmjs.com/trusted-publishers/), and
[provenance requirements](https://docs.npmjs.com/generating-provenance-statements/).

Rollback never replaces or reuses an already published version's bytes. Keep
the last known-good version installable; build, package, and live-validate
a higher corrective candidate through the same gates; then publish it,
deprecate the bad version with a message naming the corrected upgrade, and move
npm dist-tags as applicable. Prefer deprecation to unpublishing; npm does not
allow an unpublished name/version to be reused. See npm's
[deprecation guidance](https://docs.npmjs.com/deprecating-and-undeprecating-packages-or-package-versions/)
and [unpublish policy](https://docs.npmjs.com/unpublishing-packages-from-the-registry/).
