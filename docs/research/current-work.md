# Current Work Checkpoint

Last reviewed: 2027-01-02 UTC

This is the replace-in-place recovery checkpoint described in
[`AGENTS.md`](../../AGENTS.md). Earlier checkpoints, from the 2026-07 release
candidates through the 0.4.9 preparation, and the historical release evidence
are preserved, with private identifiers redacted, in
[checkpoint history](checkpoint-history.md).
Standing architecture decisions live in the
[presenter plan](native-overlay-presenter-plan.md).

## Active goal

Check device callback order during rapid reconnects with the matching
native addon and JavaScript package. The [offline probe](test-findings-ledger.md#steam-input-device-order-001--settled)
reproduced out-of-order delivery with independent queues. One queue per
active set of client device listeners preserves native dispatch order.
The [regression tests](../../tests/steam-bridge.test.cjs) cover registration,
shutdown, listener isolation and stale controller polls. Physical device
timing and signed cross-platform packages still need verification.

### Linux keyboard recovery

Qualify Linux X11 keyboard recovery independently of the signed 0.4.23
build. The host compares tracked keys with server state on focus return.
It releases tracked keys that went up in another window and suppresses
repeats of keys first pressed there. The Electron forwarder keeps Super
on shortcuts and refreshes Alt and Super on pointer events.

On Debian 11 with a virtual X11 display, four of four deliberate presses
worked after switching windows. Seven shortcuts with an extra Super
modifier stayed blocked. Four exact shortcuts worked after release.
Two keys held before returning generated zero unintended inputs and
one action each after a fresh press. All 30 Linux surface tests passed.
The production addon loaded separately. The behavior checks used a test
host. Live Steam and device checks remain open.
See [input findings](test-findings-ledger.md#linux-keyboard-and-controller-input).

The signed [0.4.23](https://github.com/jstroh/steam-bridge/tree/v0.4.23)
at `551d15ba` passed all nine [main CI jobs](https://github.com/jstroh/steam-bridge/actions/runs/53208183684)
before tagging and all five [release jobs](https://github.com/jstroh/steam-bridge/actions/runs/53209686633).
Windows verified the signed addon and timestamp. The Linux package loaded on
Debian 11. The verifier now rejects incomplete or failed `ldd -r` scans.
npm publication and live qualification are still pending.

Keep the signed [0.4.22](https://github.com/jstroh/steam-bridge/tree/v0.4.22)
at `f50bfcf8` intact for qualification. [Main CI](https://github.com/jstroh/steam-bridge/actions/runs/53059355517)
passed all nine jobs before tagging. [Tag CI](https://github.com/jstroh/steam-bridge/actions/runs/53059944869)
passed nine jobs and the [release workflow](https://github.com/jstroh/steam-bridge/actions/runs/53059944872)
passed five. Windows verified the signed addon and timestamp. The resulting
package is still pending live checks and npm publication.

The development lock uses tar 8.2.5 in the packaging tools and the
[node-gyp adapter](../../vendor/gyp-tar/index.cjs). Node 22.22.2 and npm
12.2.3 on macOS arm64 passed the engine-strict install with scripts disabled,
npm audit, 636 JavaScript tests and package smoke. The consumer package
dry run produced the same contents as the build using tar 8.2.4. The Linux
dependency change below still needs CI and native session testing.

The earlier [0.4.21](https://github.com/jstroh/steam-bridge/tree/v0.4.21)
package at `1efb582` remains a separate signed reference. Its
[main checks](https://github.com/jstroh/steam-bridge/actions/runs/52378115141),
[tag checks](https://github.com/jstroh/steam-bridge/actions/runs/52380537533)
and [release build](https://github.com/jstroh/steam-bridge/actions/runs/52380537491)
passed.

The [copy contract](windows-copy-completion.md#failed-imports) preserves
pending and visible frames after rejected imports and reports whether a
producer can release a failed copy. [Steam Input](../steam-input.md) keeps
continuous holds across stale polls and avoids new actions on focus or
controller changes. The signed build also uses the [isolated npm setup](../../.github/actions/setup-build-npm/action.yml)
and [CLI 4 symbol checks](../../scripts/verify-windows-native-symbols.cjs).

The 0.4.22 build invokes the root TypeScript CLI by path in both
workspace scripts. On a clean npm 12.2.3 macOS install, the shared
`tsc` shim selected TypeScript 6.0.3 from the compiler API dependency
instead of the pinned 7.1.2. Keep the version 6 API for
[manifest generation](../../scripts/native-binding-manifest.cjs).
On Node 22.22.2 the direct 7.1.2 build matched all 17 JavaScript files
from the macOS 6.0.3 build byte for byte. Changes were limited to source
maps and member order within object types in one declaration file.
Typecheck, the package smoke test and the
[build policy check](../../tests/build-glob-policy.test.cjs) passed.
Keep this tooling change separate from 0.4.21.

In 0.4.22 the [Electron example](../../examples/electron-basic/package.json)
now targets 45.8.3. Both Electron version checks and the packed consumer
check passed with Node 22.22.2 and npm 12.2.3. On Windows x64 and macOS
arm64, Electron 45.8.3 running in Node mode loaded the signed candidate's
0.4.21 package and found every one of the 1,159 required native functions.
Neither check initialized Steam or exercised the renderer, input or overlay.

The [Cargo lockfile](../../Cargo.lock) selects cc 1.17.0 and
find-msvc-tools 0.1.19. Rust 1.101.0 passed all 56 native tests on
macOS arm64. The Linux x64 addon from 0.4.22 requires glibc 2.33 and 2.34.
CI and Release now share a [Zig 0.14.1 build](../../scripts/build-linux-addon.sh)
and enforce a glibc 2.31 ceiling for the addon and both SDK libraries.
The cross-build resolved all 1,049 Steam imports and loaded 1,159 native
functions under Node 22.22.2 in an emulated Debian 11 environment. In that
environment the release verifier rejected the 0.4.22 addon and accepted
the cross-build with the same SDK libraries. See
[the Linux ledger](test-findings-ledger.md#linux-x64-release-compatibility).
The Windows dependency tree resolved. Windows SDK discovery, platform CI
and live Steam sessions still need verification on this revision.

The 0.4.22 [Electron forwarder](../../packages/steam-bridge/src/electron.ts)
now marks repeated key downs with Electron's `isautorepeat` modifier. The
[renderer comparison](test-findings-ledger.md#electron-input-repeat-001--settled)
confirmed correct flags on Electron 45.8.3. Typecheck and all 627 JavaScript
tests passed. This fix is separate from the signed 0.4.21 candidate.

[CI 50743357284](https://github.com/jstroh/steam-bridge/actions/runs/50743357284)
at `c98ccef` passed the Windows delayed-fence test, including event query
reuse. Windows reported 130 passed and 14 ignored. The separate npm check
failed. After the [build adapters](../../vendor/glob-hardening.md#build-adapters)
landed, [CI 50745772294](https://github.com/jstroh/steam-bridge/actions/runs/50745772294)
exposed an empty Windows archive when path identifiers were unavailable.
[CI 50747120805](https://github.com/jstroh/steam-bridge/actions/runs/50747120805)
passed on `3372082` with the handle-based fallback. This is the baseline.

On affected hardware qualify the signed candidate with both copy modes,
visible-window pressure, rejected imports, repeated focus and overlay
transitions, partial updates and reconnects. Record stalls, ownership and
the last visible frame. Keep
[WIN-COPY-FENCE-DWM-FREEZE-001](test-findings-ledger.md#win-copy-fence-dwm-freeze-001--open)
open until that evidence exists. No publication or live qualification yet.

## Prior Windows menu candidate

Prepare a separate 0.4.20 source candidate for native Windows menu geometry.
An ordinary caption move and exact inverse restored the original client and
outer geometry, but the native MENU rectangle remained half the client width.
This is a retained failure; successful earlier constrained-menu proof does not
qualify this different transition. The proposed correction centralizes the
existing target-width non-client calculation and follows it with one calculation
at the current actual outer rectangle. Owner-thread and reentrancy guards reject
unmeasurable or changing state. A present setter with supported PMv2 requires
the complete coherent measurement capability set. Partial supported-modern sets
are explicitly unavailable before target calculation or any minimum result, even
when context entry might succeed; missing metrics cannot waive setter failure or
mix system DPI with PMv2 physical geometry. The complete modern path requires
successful context entry, window-context readback and positive actual window DPI.
A missing setter or unsupported/unavailable PMv2 capability retains the original
same-caller legacy policy. Only an absent legacy window-DPI export uses labelled
system-derived DPI; a present getter returning zero is a failure. Minimum entry
checks policy/context and the checked DPI reading before all result paths,
including no-menu and failed-adjustment fallbacks, without acquiring probe TLS.
Both calculations use the same policy and current HWND. If minimum measurement
fails, only a stable current size already satisfying both minima in that policy
may provide the conservative tracking floor. Legacy policy is not verified
physical PMv2 geometry. Target wrapping is preserved; presenter/copy/scheduling
behavior is unchanged.

The R4 compatibility correction preserves the intentional optional-DPI Windows
10 path in `WIN10-NATIVE-LOADER-001`, including exports-present systems without
PMv2 support. All five supplied postimages matched before formatting. Candidate
version 0.4.20 was absent from the normal remote tag and registry queries at
preparation; no commit, tag, signing, publication or consumer adoption occurred.

On exact pre-format R4, JavaScript syntax, five focused source tests, the full
JavaScript suite (574 passed, three skipped), API coverage, TypeScript, supported
platforms, pinned npm 11.17.0 and pinned/latest Electron 45.5.0 checks passed.
The formatter check failed on four normal formatting hunks in the two Rust
files. Only those hunks were applied; formatter and all five affected source
tests then passed. The full suite and other gates are retained pre-format
results, not relabeled as reruns. Earlier V3/FINAL2 failures and checks remain
historical evidence. No dependencies were reinstalled for R4; the earlier locked
`npm ci --ignore-scripts` installed 410 packages and audited 415 with zero
vulnerabilities. Source/privacy/whitespace checks and unchanged-file inventory
remain required on the final combined candidate.

Native compilation, Rust policy tests and native loading are not run locally:
the retained Code Integrity 3077/3033 refusal remains controlling. Normal
exact-source CI, new signed cross-platform artifacts, affected menu-transition
and minimum-size proof, and actual legacy-host outcomes remain required.
Source checks cannot qualify runtime geometry or minimum enforcement.

Separately, an unchanged signed consumer's ordinary action comparison retained
native median FPS 53.05 after caption Minimize/Escape, 59.9 after one client
click and observed stop, then 53.35 after caption Minimize/Escape again. The
fully contained blocks had 29/48, 0/49 and 31/50 native intervals below the
unchanged 57 FPS floor. The client click caused movement before stopping and
changed world position; physical pointer coordinates were not retained. This
is action-correlated failure evidence, not current tooltip causality or a menu,
FPS or original-player-crash cure. Preserve all adverse and transition rows.
The earlier known caption-tooltip evidence remains limited to its own source
and trace. See `WIN-MENU-CONSTRAINED-GEOMETRY-001` and the hybrid recovery
reconciliation in the findings ledger.

A later unchanged-consumer keyboard-versus-caption comparison retained native
medians 59.9 after a safe client click and observed stop, 59.9 after observed
System Menu keyboard Minimize/Escape without another client click, and 53.7
after caption Minimize/Escape. Fully contained intervals below 57 FPS were
0/50, 0/50 and 32/51. Successful physical-cursor boundary reads matched between
the first two blocks and differed in the caption block; they do not establish
continuous stationarity. Native rectangle diagnostics are caller-context
dependent and forwarded without scaling, so no physical client/chrome-region
join or fixed DPI conversion is established. The caption action and following
state read shared one failed tool call reporting a minimized window; the
individual failing subcall and input mechanism remain unknown. All seven phases
and natural game/actor exit, private-job empty and stream/resource cleanup
completed. Retain the original failures, mixed/transition rows and coordinate
limits; this is action association, not a tooltip cause, FPS cure or menu-repair
qualification. The six code/test/version paths remain the five-reviewed source
candidate; this documentation-only refresh requires supplemental exact review
before source integration. No commit, push, tag or new CI is claimed.

### Retained 0.4.19 source and local-check history

Prepare a separate 0.4.19 source candidate for a Windows restore transient.
The existing positive-rectangle decision now rejects raw zero or negative
client extents before render_surface's own synchronization, swapchain resizing
or drawing. The iconic path still synchronizes and suspends presentation;
positive extents retain their existing behavior. An outer pump can still
synchronize presentation state before calling render_surface; the guard preserves
its dirty source flag rather than preventing all synchronization. Focused tests
exercise the
same production decision, including a restored 181-by-zero client and valid
one-pixel dimensions. The source-flow assertion checks placement separately;
helper unit tests alone do not prove no-present behavior. This is not a proven
runtime cure. See
`WIN-RESTORE-ZERO-CLIENT-PRESENT-001` in the findings ledger.

Windows source checks pass: pinned npm/platform checks, API coverage, native
format/check and lock-only audit (zero vulnerabilities). The full test gate
passes 107 package/publisher checks, 574 JavaScript tests (three skipped), and
124 Rust tests (13 ignored). Two focused raw-extent tests pass. The initial
full gate exposed a stale iconic-branch source assertion; its updated assertion
also checks the new guard before render_surface's own sync and resize.
Canonical signing, cross-platform artifacts and real signed-product restore
qualification remain pending. Local generated native bytes are not an immutable
signed release artifact. The known native-Windows package-smoke Unix-fixture
limitation remains deferred to the normal supported CI lane.

The first exact source push's CI stopped at check:electron:latest: the smoke
example pinned 45.4.1 while the registry stable release was 45.5.0. Package
smoke did not run and no 0.4.19 tag was created. A separate fixture-only delta
pins the example and lockfile to 45.5.0; the Windows ASAR configuration already
derives its version from that example and needs no source edit. The latest
check is retained unchanged. The native guard and consumer product runtimes
are unchanged by this fixture update. Pinned/latest checks, full npm tests (107 package, 574 JavaScript, 124 Rust
passes; three JavaScript skips and 13 Rust ignores), API/platform/format checks
and zero-vulnerability lock audit pass on the fixture candidate. The original
CI platform checks and dependency audit all passed; only its latest prerequisite
failed and downstream Node jobs were skipped. New exact-final review and
source/tag authorization remain required before another source push or build tag.
A separate local native:check exited 101: Code Integrity events 3077/3033
blocked rustc loading a generated tokio_macros DLL. Preserve that refusal;
do not rename, relocate, re-sign, change protections or retry an equivalent
route. Full native tests passed in the same candidate, and the unchanged
native source had passed all three original CI platform checks. This does
not turn the blocked local check into a pass; exact new CI remains required.
The immutable 0.4.18 native candidate and publishing-tools tag are preserved.
The following publication checkpoint is retained context, not authorization
to rebuild, replace, retag or publish those artifacts.

### Retained publication checkpoint

Prepare a separate publishing-tools correction for the immutable `v0.4.18`
candidate at `0c14556c3a18c0aaa1125aa2c2a273bfe0f5e9e0`. Its source, tag,
original successful Release attempt, tarball and native payload stay unchanged.
The correction recognizes only the three exact existing Electron safeStorage
deprecation messages, records their count without filtering the original log,
and rejects unknown, malformed or duplicate output. It does not admit CDP.
The new stderr policy retains strict validation of older policy receipts.

The controlling release and standalone-proof documentation changes with the
verifier. The receipt, configurator, publisher and isolated ASAR-tool self-tests
pass, including synthetic startup logs, strict negatives and legacy receipts.
A preserved-log regression rejects the original startup bytes before the
correction and accepts their exact hash/size afterward. Five independent final
source reviews remain pending. Full package smoke is deferred to the approved
CI epoch because it builds the workspace and probes a native binding; neither
operation belongs to this source-only correction. A separately approved
immutable tooling ref and its exact CI remain required before publication.

Protected production-consumer runs exercised both GPU copy-device paths with
natural exit and cleanup. Exact publisher pacing and wait-counter checks pass
on the retained evidence; this is not a blanket performance or original-stall
resolution claim. Missing normal-window manual checks and minimize/resume
markers require a fresh focused observation using the unchanged controller.
Do not replay combat, rebuild the frozen payload or revive old signing fixtures.

The explicitly requested patch release 0.4.17 is public on npm (`latest`) and as
the Latest GitHub Release. It carries the shared-texture first-failure
diagnostics below and the QA example on exact stable Electron 45.3.4, and it
supersedes the unpublished `v0.4.16` tag, which stays as tagged and is never
reused. Preserve the strict latest-version check and all release-proof gates.
The 0.4.16 record below is kept as history.


Superseded dedicated-copy selection policy (2026-11-21): ring selection
prefers an unreserved slot whose last host-sampling fence value is already
complete. When no such slot exists, selection falls back to the original slot
and preserves its GPU wait and fatal deadline. It does not drop indefinitely.
Three exact-production-helper tests cover the four-slot reservation/readiness
space (8,000 states), and Windows-target tests compile with an isolated
build-script stub; the exact committed source also passed the full Windows CI
Check job with the real SDK. These checks are not native GPU execution or a
causal fix for a reported stall. Complete the controlled two-device queue/fence fixture,
new immutable package qualification and consumer QA before delivery.
Reports also include original-host stalls outside the dedicated ready-slot path;
keep the mixed stall investigation open. The asynchronous diagnostic correction
preserves the originating record without treating missing metadata as health.

Completed 0.4.17 release (2026-11-19 UTC):
- Source 871c6434bdffcb9ba4e7e0d02c8597685e9f166a, annotated tag `v0.4.17`
  (object 106704454fc3b50391e2b08b8c7ab2ab4e3a7797). Main CI 44426681418, tag CI
  44427332203 and Release 44427332148 attempt 1 all succeed, including Windows
  signing and the final tarball/ASAR gate. Canonical TGZ SHA-256
  ae23c07eb1f15d8d6b2a1adbebe8d485a77a5e4f3116f8506a6b39be468b5c94; the
  downloaded candidate passes verification-only `--require-publishable`.
  Windows addon/PDB debug ID 31a9a441-4bee-4bd5-bd48-fda051939d30-1.
- Fresh schema 8 live proof, receipt SHA-256
  052f0f467137d9f6318ea7488a38a3343905131a2a4d52f4ded9c771e2888876. The actual
  game consumer is a byte-for-byte copy of the isolated consumer that qualified
  0.4.15, with only `node_modules/steam-bridge` replaced by the exact 0.4.17 TGZ
  (normal directory, four-rule ACL, Limited launch, fresh profile, real signed-in
  Steam client, DevTools closed). At 60 Hz: game median paint, fresh-texture and
  native-present FPS 59.9 over 246 samples, Steam-overlay median present 59.7
  over 18 samples, 14,114 asynchronous copies with no timeout, slow copy,
  saturation drop or device loss, and stderr limited to the Valve banner pair.
  The ordinary Friends overlay opened from the QA menu and closed with Escape.
- Publish 44430289834 from tooling `v0.4.13` (0ef690e, CI 41414411467) after the
  `npm-production` approval. npm integrity
  `sha512-ZmxofmEY12nnZby00rf2wKPctn7ApgGLX+OF4nIMzGrKJ85a+Zu9m3RmsrFGhz+SxUlTuGuNK0y/rVhGxs4fSg==`
  equals the canonical TGZ, with a signed provenance statement. The GitHub Release
  holds the TGZ, Windows bundle, audit, native-load result, receipt, both
  publish-epoch proofs and the PDB. The proof secret is deleted.

Shared-texture copy diagnostics (2026-11-18, after the `v0.4.16` tag and not in
that candidate): when a terminal copy failure arms the stalled-copy guard, the
renderer now first records that failure in bounded, write-once state: a 512-byte
message, the timeout diagnostics, its age, and the number of later guard
rejections. The internal native binding
`getNativeOverlayHostSharedTextureCopyFirstFailure` reads it, and later
synchronous submission failures carry it as
`NativeOverlaySharedTextureCopyError.firstFailure`. Error messages, release
safety, and recovery timing are unchanged. Verified: JS 481/481, other unit files
94/94, API coverage, macOS native 56/56, Windows-target check, clippy (no new
warnings) and fmt. The four Windows-only Rust tests were only compile-checked:
Smart App Control blocks local builds on the Windows host
(`WIN-DEV-BUILDSCRIPT-CONTROL-001`), so CI runs them. These synchronous diagnostics
shipped in 0.4.17. The
production stall it diagnoses is `WIN-COPY-FENCE-DWM-FREEZE-001`.

Electron freshness (2026-11-18, after 2412223 and not in the `v0.4.16` candidate,
which stays on 45.3.2): [Main CI 44413870933](https://github.com/jstroh/steam-bridge/actions/runs/44413870933)
for 2412223 passes both security audits and all three native-platform checks;
the x86_64-pc-windows-msvc job's `npm test` runs and passes the four
Windows-only `shared_texture_copy_first_failure_tests`. Package smoke fails only
at `check:electron:latest` because npm latest moved to 45.3.4 (published
2026-11-17), so its package smoke did not run and the dependent Node runtime
jobs were skipped. 3ae831e pins the example and its lock to 45.3.4; the Windows
ASAR fixture derives its version from the example. Its
[Main CI 44420127644](https://github.com/jstroh/steam-bridge/actions/runs/44420127644)
passes every job, including Package smoke and the Node 18/20/22/24 runtime jobs.
The same tree passes on Apple Silicon macOS with pinned npm 11.17.0 and Node 26:
latest-Electron, supported platforms, full tests (575 unit passes, 104 release/
package passes with 3 platform skips, 56 native passes), native formatting/check,
API coverage, complete package smoke and a zero-finding lock audit. The packaged
45.3.4 runtime loads all 1159 required native methods, the earlier 1158 plus the
first-failure binding. This is native-loading compatibility, not live
Steam/gameplay proof.

The unchanged 0.4.15 source is 4062ac078b7e156311f9771336d5f2973884593e.
Its main [CI43709795591](https://github.com/jstroh/steam-bridge/actions/runs/43709795591)
failed only the stale Electron 45.2.1 latest check; its tag
[CI43709798065](https://github.com/jstroh/steam-bridge/actions/runs/43709798065),
[Release43709798145](https://github.com/jstroh/steam-bridge/actions/runs/43709798145)
and [Publish43714051975](https://github.com/jstroh/steam-bridge/actions/runs/43714051975)
succeeded. npm latest and the public GitHub release are 0.4.15.

Current changes are the example Electron pin/lock and root/package/lock patch
versions. Apple Silicon macOS checks pass with pinned npm 11.17.0 and Node 24:
latest-Electron, supported platforms, full tests (571 unit passes, 104 release/
package passes with 3 platform skips, 56 native passes), native formatting/check,
API coverage, complete package smoke and a zero-finding full lock audit. The
exact 45.3.2 packaged Electron runtime loads all 1158 required native methods.
This is native-loading compatibility, not live Steam/gameplay proof. A complete
SSD source snapshot preserves runtime-relative paths; existing checkouts remain
untouched.

Source 4aa4bae4c7e207fc139b2a3388038d8e5d556f51 is pushed to main and
tagged as immutable v0.4.16 (annotated tag object
fe507c041dd98d3ebdce6df62d5b835f7cbb28ae).
[Main CI 43763247036](https://github.com/jstroh/steam-bridge/actions/runs/43763247036)
succeeds, including the previously failing latest-Electron check, package smoke,
all three native platforms, security and packed Node 18/20/22/24 compatibility.
[Tag CI 43763302070](https://github.com/jstroh/steam-bridge/actions/runs/43763302070)
and original [Release 43763302125](https://github.com/jstroh/steam-bridge/actions/runs/43763302125)
attempt 1 succeed. All three prebuilds, Windows signing and the final exact
tarball/ASAR gate pass. The canonical candidate is retained in artifact
[`steam-bridge-windows-publish-package-gate`](https://github.com/jstroh/steam-bridge/actions/runs/43763302125/artifacts/14181940856),
with the PDB retained separately in that same run. Independent downloaded-byte
verification passes: all 9 native/runtime files equal the 89-file canonical TGZ,
the retained Windows bundle/source/signature audit passes in verification-only
mode, and the Windows addon/PDB debug ID is
85072ec3-39d7-4748-bf5e-dde1f7a19298-1. Canonical TGZ SHA-256:
817de2f4178d65c197d35edaf01fe6e92e741e5c0bf1ca7b97007d5257eef692.

The maintainer explicitly instructed skipping fresh Windows gameplay testing;
none was run and Windows gameplay remains unverified. The unchanged publisher
requires a matching schema 8 receipt and offers no waiver input. Its predecessor
route also requires the same Electron version, so 0.4.15 proof cannot qualify
this upgrade. Do not fabricate proof, reuse the incompatible receipt or bypass
that enforced gate. npm publication remains blocked by the missing exact proof;
the publisher was not dispatched. No 0.4.16 npm publication, public GitHub Release
or live qualification is claimed. npm/GitHub latest remain 0.4.15. This closeout
only records source/build verification and the publication blocker; the tagged
candidate remains unchanged.

### Completed 0.4.13 release (historical)

The human-requested signed normal stable0.4.13 GitHub/npm release is live and
independently verified. Do not dispatch, publish, rebuild, repack or retag it again.
The README refresh and open-PR review are completed. Both public READMEs are
equivalent and regression-checked; PRs20/21 were closed as fully superseded by
main, including their transitive dependencies/action pins. No stale lockfile was
merged. Published0.4.12 and its receipts remain immutable.

### Frozen signed0.4.13 candidate

Source0ef690ec4a137f592ff9f718f4673e21376c645e is tagged as immutable
v0.4.13; annotated tag object21dc3d912f9d39a9deabf865ef46933c9acc55c0
peels to that source. Do not rebuild, replace native bytes, or retag it.
[Main CI41413811659](https://github.com/jstroh/steam-bridge/actions/runs/41413811659),
[tag CI41414411467](https://github.com/jstroh/steam-bridge/actions/runs/41414411467)
and original [Release41414411589](https://github.com/jstroh/steam-bridge/actions/runs/41414411589)
attempt1 succeed. Release includes all three native targets, Windows signing
and the final canonical package audit. Original checkout logs explicitly fetch,
peel and check out refs/tags/v0.4.13 to0ef690e before dependencies; REST short
ref names alone are not treated as full-ref proof.

Canonical TGZ:12,156,737bytes,
SHA2564cc33d4310dce989e9b00e0f217c1a7aa11804cf9ddaca47adcd6d615e50572c.
Its complete89-file/39,287,146-byte normal-install content fingerprint is
06e68d5963a49a7695a5c90421a3d0037211d1f83ea19a6ffc0da3e5611650f9.
All nine native/runtime members equal the original downloaded artifacts.
Windows bundle417,077,248bytes:
da148fe6b267e0a0f78b5e3f9045841fee389ea69a90ba9c26ba77b91431ab01.
Audit21,074bytes:
ea60e4cae01665cf943ff9d9a2b03e51cb3d70efd3bf1bef834143f63e83874e.
Native-load result726bytes:
d45d94c58cd8592e3b7c137d79d16e2a20b86c5c3e005ed93e3ebf2947c2b21b.

The exact Windows addon is11,321,120bytes,
SHA25662d5d58afe99b05db4e62bbf56b04dc22d2f469ca21443df31fb2042172d1cb5,
with Valid Pixel Games LLC Authenticode and Microsoft timestamp. Signed and
unsigned PE-content hashes agree:
8abb6466921c85bf3fbbd0ef31d0d7af37b49f7605e43d66f2bbe3b5b8e78c6e.
Matching PDB debug ID79329bcc-eb70-44e0-b0a3-1273a372c554-1 is verified.
The PDB is5,263,360bytes,
SHA256916d9dfb3f7efb134b19e5068b201956e26a6bce78f94dd12759c5afa3f08a7f.
The canonical verification-only publishability check and independent complete
artifact/provenance/PE reconciliation pass. Twelve non-generated packaged
sources differ from Git only by Windows CRLF conversion, not raw Git-byte
equality. CI native loading is not protected local actual-game proof.

### Build-tool repair completed

The prior16 moderate audit findings are repaired, not waived. Foundation
31957a9db6135bd09abb811550fbb7ebbae3d22a retains five licensed, matching-major,
build-only derivatives and reproducible plain-source archives. Full-SHA HTTPS
pins/SRIs select them. Modern glob13/minimatch9/10 use narrow upstream repairs;
legacy3/5 genuinely bound expanded component allocations before splitting/parsing
without inventing the absent newer optimizer. See the
[repair/provenance](../../vendor/glob-hardening.md) and
CROSS-BUILD-GLOB-AUDIT-001. Ten focused original-control/archive/actual-caller
checks, clean Windows/Linux HTTPS installations, full audits and Linux package
smoke pass. Full Windows tests pass107 candidate/epoch/protection cases,
566 unit passes/three skips and112 native passes/13 hardware ignores.

Preserve the negative resolver evidence: relative-file overrides resolve against
nested callers, and npm10 rejects/misresolves this replacement graph despite
clean audit output. Build npm11.17 is explicitly bootstrapped with scripts
disabled and checked through its active CLI before install/audit. Publisher
bootstrap stays after exact epoch identity proof. Signing isolation,
OIDC/protected environments, public Node18 engines and runtime CI remain intact.

### Published0.4.13 and completed protected QA

The fresh unchanged-candidate run completes all seven protected phases and17
owning-operator manual observations, natural root/actor exit0, empty job, drained
streams, closed resources and task removal. Complete candidate identities/DACLs,
all13prequalified PEs and223external bindings reconcile independently. Eight
distinct candidate files actually map; do not claim every qualified PE executed.
The isolated consumer's89Bridge files and the source game's151files remain
unchanged. The Mac's idle local IPC helper is left untouched as instructed.

The unchanged schema8 generator passes. Gameplay463samples have median
paint/fresh/native59.9/59.9/59.9FPS;106qualified overlay samples have median58.4
at60Hz, above57. Its132-byte stderr is exactly the allowed Valve startup pair.
Current120DPI/1600x900physical client differs from the old240DPI/3200x1800 run;
this qualifies the present profile but does not prove streaming-only causation.
The earlier failed result and raw logs remain unchanged.

Receipt content-domain SHA256:
0fdac5d5132a32ec42766c18f4c6e65d39384222b90049bd706415eade499c65.
Serialized receipt-file SHA256:
06b291fcb070b618713bb42d686ec945ed6b3aad445e391980bc0ebe80f06e00.
Independent parser reproduction, exact-TGZ/bundle/native verification and the
publication verification-only/configuration dry run all pass. The matching PDB
debug ID is reverified without rebuilding.

[Publish41579053411](https://github.com/jstroh/steam-bridge/actions/runs/41579053411)
succeeded after the actual required-reviewer approval, using the unchanged
0ef690e tooling/candidate epochs, tag CI41414411467 and original
Release41414411589attempt1. Deployment7510532464 and the existing required
reviewer, allowed-tag policy and OIDC configuration remain intact. The initial
registry processing delay resolved without a second dispatch or publication.

[npm0.4.13](https://www.npmjs.com/package/steam-bridge/v/0.4.13) is public and
latest. Its downloaded12,156,737-byte TGZ matches the canonical SHA256 above;
all89installed files match the original package fingerprint. The official npm
signature/attestation verification passes with no invalid or missing entries.
Authenticated SLSA bindings agree with the exact tag/source/workflow/run/attempt;
the downloaded Windows addon retains Valid Authenticode. No installed package
code was executed during this data-only verification.

The [stable GitHub release](https://github.com/jstroh/steam-bridge/releases/tag/v0.4.13)
is public and latest, published2026-11-03T04:51:37Z. All eight assets were
independently downloaded and matched by size/SHA256 before publication: canonical
TGZ, Windows bundle, package audit, native-load result, actual live-proof receipt,
matching PDB, and both publication-epoch snapshots. Anonymous public tag/latest
metadata independently reconfirms all eight uploaded asset digests and sizes.
The two epoch snapshots are legitimately byte-identical immutable bindings;
their separately executed workflow checks are retained. The release-scoped proof
secret is removed and its absence verified; durable proof remains attached.

The complete original151-file installed game is unchanged. The idle Mac helper
is untouched. This generic library publication does not qualify, rebuild or
promote a changed consuming application. No current publication blocker remains.
The documentation-only closeout has independent accuracy/privacy review;
supported-target, API-coverage, added-text privacy and whitespace checks pass.
No executable source, packaged bytes or release policy changes in this closeout.

### Earlier failed baseline and retained recreation evidence (historical)

The following observations and proposed next steps describe their earlier
epochs only. They are superseded for publication by the completed qualification
and verified public release above, not instructions to repeat completed work.

The earlier protected isolated actual-game run fails schema8 overlay pacing.
At that stage no passing receipt or publisher dispatch exists. Native/static
success and a clean lifetime alone do not establish a passing result. Its
retained evidence below is not replaced by the later successful qualification.

A bounded recovery search found the older temporary game assemblies/source
snapshots empty, but the generic registered-task contract, actor, manager,
raw channel, held-tree and protection sources remain in the consuming
application's QA source tree. The human explicitly chose recreation of an
isolated setup, completion of QA and publication, with no installed-game writes
or signed-candidate rebuild. The obsolete backup question is superseded.
The existing task engine and its prior lifecycle fixes will be reused, with
new closed candidate/source/native-trust/external-runtime pins. Old0.4.12
constants, SAC records and runtime baselines will not be reused as approval.
The ordinary pinned Core7.6.5 host and unchanged RemoteSigned/FullLanguage
policy still match. No game, Steam, task, native lock route, security/privacy
setting or notification state has changed in this recovery continuation.

Restore the retained reviewed source cohort/setup, rebind this exact complete
TGZ as a normal-directory isolated consumer, establish current transactional
deployment/protection and Limited-task/actor/image/module evidence, then run
the four required standalone cases with genuine17 manual observations and
unfiltered separate streams. Do not reuse old0.4.12 receipts, consumer waivers
or execution/device approvals, or invoke native lock routes directly.

Recreation is now data-verified: the isolated actual-game derivative contains
7,435files/614,915,534bytes and827directories including root. Its complete89-file
Bridge install matches the canonical0.4.13 TGZ; independent ASAR/source/package
reconstruction agrees and the installed game's complete before/after inventory
is unchanged. A fresh captured-recovery preparation passes both canonical
schema2 audits for all8,262objects, seals protection and closes every recovery
capability. Independent raw/source/result reconciliation agrees. Steam is opened
normally and signed in; no installed game or candidate native code is launched.

The first current registered-task preparation obtains genuine same-held-file
positive trust for all13candidate PEs and218current external files, then the
parent rejects case-only spelling differences between module-path hints and
canonical Windows names before creation. Resources close, streams drain and the
owned task is removed; preserve this failed record. A narrow prospective
case-insensitive path comparison retains exact hashes, full identities, trust
and unknown-module rejection. Its61source/pure/compile-only checks include the
actual failing-before retained record and wrong-path/hash/signer negatives.
This is not actual-game/manual/schema8 proof or publication readiness.

The corrected current task then passes preparation and suspended/resumed native
creation, displaying the actual game's ordinary character-selection shell.
The first phase fails closed on five additional unqualified Windows module
paths. The owner stops the game, drains streams, closes resources and removes
the exact task without cleanup errors; no natural-exit/manual pass is claimed.
Those observed paths are not automatically approved for another run.
Unfiltered stderr also contains three genuine Electron45 synchronous
safeStorage deprecation warnings, in addition to the allowed Valve pair.
The strict Bridge stderr gate therefore cannot pass this unchanged consumer.
No warning filtering, notification stub or consumer exception is applied.
A bounded older-consumer search finds only an unsigned Electron44.4.3
assembly without this candidate's trust bindings; it is not substituted or
launched. The human approved a supported encrypted-storage API migration only
in the isolated QA consumer. The private draft uses real asynchronous Windows
encryption, fresh serialized reads and generation-checked transactions;
legacy/Mac storage stays unchanged. Adapted mocked notification tests pass173,
with13 new storage and11 ownership/multiprocess cases passing. Independent
review found shutdown, delayed-prompt and routing-lifetime races; those are
corrected prospectively and failed test records remain. This is source/unit
proof, not another game pass. Finish final exact-source review, then stage a new
derivative with fresh inventory/protection and qualified external inputs.
Preserve the first protected copy, installed game and frozen Bridge package.
The fresh derivative's7,436files/827directories independently reconcile with
all89Bridge files and all13unchanged signed PEs. Both schema2 protection audits
pass for8,263objects; all recovery capabilities close. The registered Limited
task obtains223held external-file observations and completes all seven phases,
the seventeen owning-operator manual checks, exact original window geometry,
natural game/actor exit0, drained streams, typed disposal and task removal.
The independent reviews accept the source/staging/protection evidence.

The compatibility fix removes the actual deprecated-storage warnings:132bytes
of stderr match only the canonical Valve pair. Unfiltered gameplay401samples
have59.9/59.9/59.9median paint/fresh/native FPS at60Hz. All38overlay samples are
below the57FPS floor: median54.9, range48–56.8. The unchanged schema8 generator
fails closed; no receipt is created. Visual/manual success does not waive that
failure. Parsec is running and producing FPS telemetry, but causation is not
established. The human approved one temporary Parsec-close/reopen comparison.
Its window-close leaves the background host active; stopping the exact user
process once causes the unchanged service to restart it. Read-only service
review finds Start/Stop rights restricted to SYSTEM/Administrators, with no
enabled administrator membership in the current token. No service Stop/Start,
elevation, startup or permission change is attempted. Parsec is restored running
in the background with its executable hash unchanged and service Running/Auto.
No comparison game is launched, so do not claim a Parsecless result or repeat
the ineffective process stop. The approved comparison remains pending a genuine
normal Quit/isolation condition. Keep the failed raw logs and
all earlier protected copies. This Bridge work does not authorize a separate
installed-consumer notification test or transfer another release's FPS waiver.
The latest bounded continuation finds no connected viewers in Parsec's documented
bottom-left connected-user area on two fresh normal-UI observations. A private
screenshot is retained. This supersedes the missing current-viewer observation,
not the earlier failed run, and does not claim process-free or sustained stream
inactivity. No hotkey, guest kick, authentication, setting or service action is
taken. Keep the host running and recheck viewer state during the comparison.
The existing secondary Windows QA task receives a coordination request, but its
Mac-owner lookup also fails because that host is unavailable. No Mac message or
exclusive-slot acknowledgement is claimed. Read-only checks find no secondary
Windows or Deck Steam/game processes; the original Mac IPC helper remains live.
Its exact user-domain job and original plist restoration path are verified.
The human explicitly instructs leaving that idle helper alone and then directs
npm publication. Do not stop, restore or change it. Source reconciliation finds
that orphan-IPC cleanup is a macOS startup/health warning, not an encoded Windows
schema8 or publisher gate. The broad historical zero-remnant procedure must not
be turned into a claim that this helper owns another Steam login. A fresh scoped
check shows its existing launchd child has no network sockets and no Mac Steam
client, web helper, overlay or game is running. Retain this specific procedural
exception and do not claim zero helper processes or an owner acknowledgement.
Continue the already-approved Windows comparison with current account/capture
admission and all exact-byte, protection, signing, lifetime, seventeen manual,
raw-stderr and pacing requirements unchanged. Stop if another real Steam client
or account-session conflict appears. No comparison or publication is yet claimed.
Do not repeat the ineffective host-process stop.
Independent closed-run review reconciles the exact source cohort, thirteen
sealed records, seven phases, native/external bindings and actual task cleanup.
Steam is exited normally to restore its pre-QA state; a fresh process check
finds no game, Steam client or web helper. Parsec remains unchanged. Public
peer-handoff evidence is retained, but direct Mac-message delivery is unavailable
and is not claimed. Explicit-host reads of both known peer chats also return no
readable match; their asserted new human instructions are not independently
verified here. A fresh local check finds no Steam/game/notification helper,
without asserting current state on other hosts or taking over a separate task.
After cleanup, the complete installed151-file fingerprint and exact TGZ/addon
hashes still match. npm latest remains0.4.12, no0.4.13GitHub Release exists and
no publisher is dispatched. See WIN-0413-ISOLATED-CONSUMER-001 in the ledger.

After fresh schema8 proof and the protected approval boundary, configure only
the sanitized release proof and dispatch publish.yml from v0.4.13, using the
same0ef690e tooling/candidate epoch, tag CI41414411467 and Release41414411589
attempt1. Independently verify npm downloaded bytes/signature/provenance/latest,
retain all eight stable GitHub assets including PDB and both publication-epoch
files, then remove the release-scoped proof secret. No additional tooling tag
or native rebuild is needed. The current data-only release observation is not
a permit, passing self-test, runtime receipt or publication approval.

### Published0.4.12 baseline (historical proof)

Normal stable0.4.12 is published and verified. Immutable v0.4.12 remains at
1caba46bf8f873d4f8825dcf1431e509d16fefe8. The single protected
[publisher38052502921](https://github.com/jstroh/steam-bridge/actions/runs/38052502921)
used the same candidate/tooling epoch, original Release37868946050 attempt1
and tag CI37868946094. It succeeded at12:36:58UTC on2026-10-10; neither
native bytes nor the tag were rebuilt/replaced, and publishing protections,
allowed refs and OIDC settings were unchanged. The transient registry404
resolved without republishing. Registry signature and Sigstore attestation
checks pass; authenticated tag/source/workflow/run/attempt and the complete
89-file package match the canonical TGZ. Independent read-only review agrees.

The protected actual-game route now uses the required registered current-user
InteractiveToken/LeastPrivilege task, explicit saved/effective policy, held
actor/image/token/instance association and separate drained raw streams.
Seven phases and seventeen manual checks complete with exact original geometry,
natural game/actor exit0, empty job, typed cleanup and task removal. All8,877
held protection objects and112 preheld external-file observations remain
unchanged. Unfiltered logs validate529 gameplay samples at59.9/59.9/59.7
median paint/fresh/native FPS and68 overlay samples at58.7 native FPS against
60Hz; no copy failure/timeout/slow copy, device loss or frame-wait timeout.
The genuine schema8 receipt domain hash is
540831a947196a9812b2218c83bd776088a8716a15874d50aa12039eb7d42025.
Independent data review reconciles all thirteen original control envelopes,
their seals/order/phase equality and separate2224/0-byte relay streams. The
manual visual grades are the owning operator's observations, not independent
reviewer grades. A compact229-second captioned video fully decodes and ends
on a visible same-recording world; original capture and failed attempts remain.

The actual consumer uses Electron44.4.5; the audited CI example bundle's
Electron44.7.0 identity is a separate candidate binding, not44.7.0 gameplay.
The [stable GitHub Release](https://github.com/jstroh/steam-bridge/releases/tag/v0.4.12)
was published at12:52:38UTC after all eight assets were independently downloaded
and matched by size/SHA-256, including both retained source-epoch JSON files.
The downloaded PDB matches the addon debug ID and downloaded receipt validates.
npm latest is0.4.12. The release-scoped sanitized proof secret is removed.
Do not dispatch, publish, rebuild or retag this release again.

Next: consuming-application integration and its separate coherent production,
signing/exact-byte Microsoft, delivered layout, platform/device/gameplay and
desktop-notification proof. This library release does not qualify a changed
consumer production package or authorize its promotion. The Linux Steam
emulated-gamepad capture prototype is now committed on main as the low-level
`captureLinuxSteamEmulatedGamepads` facade; the Electron input service and
consumer do not call it, and it is unqualified on device. Historical preparation and
failed/source-only observations below remain evidence for their original epochs;
they are not current missing-task/live-proof/publication blockers.

### Historical normal0.4.12 preparation

The independently reviewed five-field version bump is committed/pushed as
1caba46bf8f873d4f8825dcf1431e509d16fefe8; only the three intended metadata
files entered that commit. All preserved prototype and unrelated evidence bytes
remain unchanged. Metadata equality, supported-target policy, zero-vulnerability
lock audit, all94 data-only package/epoch cases, seven verifier self-tests and
whitespace checks pass. Exact-source main CI37868603106 passes all nine jobs.
Normal annotated v0.4.12 was then created/pushed at that exact commit; tag
object1ae8ce9670c6e4bc8382beceb226a6f92578a964 peels to the pinned source.
Genuine tag CI37868946094 attempt1 passes all nine jobs. Independent first
checkout logs from CI job113622265479 and Release job113622265870 prove the
refs/tags/v0.4.12 fetch, peel and checkout to the exact source before dependency
setup. Release37868946050 attempt1 passes all four jobs. Downloaded original
native3-platform artifacts, matching Windows PDB and canonical Windows package
gate pass verification-only publication checks; all nine raw native/runtime
files equal the canonical89-file TGZ. The new TGZ SHA-256 is
9ab2892ee452eb69b45729e71fa12fb6c5fe37f66b2565cff91d03dba7a40be3;
the new Windows addon SHA-256 is
492bfc04e6a4330fd3542f2e32dda6d0d4eb81189eb5c2633a8d8eebfaed08bf.
Its independently verified addon/PDB debug ID is
7f294a8f-66e8-4d0d-a38f-01229ca50012-1. Source/build/package proof is complete;
the candidate remains pre-live and unqualified. Independent final artifact
review finds no discrepancy across the canonical
four file pins, exact source/tag/run/artifact provenance,89-file inventory and
all nine native files. The native-load JSON equals the audited executable probe
and remains CI-only evidence. The maintainer approved the new exact-file
Microsoft submission. The signed-in developer/SAC form is filled and the
verified addon selected; final review shows the correct file and full public
source/build/hash statement without asserting a new block. Submit has not been
clicked at the preparation observation. A subsequent fresh explicit CAPTCHA
instruction completed the same reviewed form and exact-file upload. Microsoft
now supplies a genuine accepted case and retained private exact-byte receipt;
status was Submitted with a Pending root determination and blank analyst reply.
A later bounded read observes In progress, still no analyst reply and a Pending
root determination. The automated protection cells report scan-completed icons
while their current-detection text says No malware detected; this is not an
analyst Smart App Control clearance or a whole-file malware determination.
Exact retained receipt and addon pins remain unchanged. That blank-analyst
observation is superseded: the accepted candidate submission now has an explicit
analyst response confirming that all submitted files were not blocked by Smart
App Control. The retained accepted receipt, exact addon and visible response are
independently reconciled. Generic In progress/Pending labels remain but are not
blockers. This clears exact-byte SAC review only, not a final malware verdict,
execution permit, gameplay proof or publication approval; observation time is
not a decision time. Original receipts and frozen0.4.11 evidence remain unchanged.
Fresh data-only ordinary actual-game preparation now
binds all89 canonical0.4.12 package files inside a fully verified7,890-file copy;
original runtime, game source, assets and inputs stay unchanged. It is not a
production assembly, protected launch, runtime qualification or publication.
A separately reviewed clean derivative now omits exactly13 stale image-library
support files, including six native leftovers outside the normal Bridge package.
Its complete7,877-file/487,007,544-byte output and unchanged original source are
verified before and after the one data-only preparation. All89 canonical Bridge
members and every other kept byte remain identical. Seven pure checks pass;
pre-use privacy/device aliases, exact policy attribution and failure-retention
findings are corrected. Exact source/test/predicate copies are retained.
Reuse this new clean QA container; retain the original unchanged. This is still
an older-game, unprotected QA assembly, not current consumer source integration,
native trust/current protection, account/capture, actual-game or release proof.
A later separate metadata reader now consumes the new SAC observation without
changing the original acceptance receipt or rescanning the candidate. Seven
pinned retained inputs remain unchanged before/after; all ten kept Windows PE
files reconcile to six exact SAC analyst bindings and four retained vendor-trust
observations. Six foreign normal-package members remain preserved. Independent
review catches row-level approval propagation and unchecked foreign kinds;
explicit normalization and negative coverage correct both before use. Twelve
source/pure checks and final exact-source review pass; the combined preparation
checks total twenty-nine passes. This is metadata reconciliation, not fresh
candidate/trust/protection, actual native operation or launch authorization.
Protected schema8 four-case proof was then still absent. No protected
publisher, local native candidate launch, GitHub Release or npm publication
had occurred at that point. Preserve the existing permissions and frozen0.4.11.

The previously approved publishing-tools-0.4.11-7aac1c0 tag was already created
at exact7aac1c05d586f0525ffb595919400b1a8fad8298. Its CI37868000465 passed
all nine jobs, but it is not used for this normal release. The existing
v0.4.11 tag, Microsoft-reviewed addon and retained package remain immutable.

### Current Windows deployment host/policy correction

The normal Core-host deployment path selected a nonexistent Desktop executable
under its own runtime directory. Its two subprocess paths also supplied policy
bypasses. A pure edition-aware host builder now preserves Core/Desktop selection
for both paths without policy overrides, rejecting unknown editions. User-confirmed
elevation, hidden windows, quoting, transaction/rollback and typed ACL checks stay
unchanged. Four failing-before regressions, all eleven focused cases,105data-only
gate cases and seven verifier checks pass after correction; exact final independent
source review finds no actionable issue. No elevation, Apply, native/game launch,
candidate rebuild, tag or publication occurs. The six-file slice is committed/pushed
as072ca806c38d18563961be18b28eb1f892302d78; remote main matches. Exact-source
CI37950918122 main-push/attempt1 succeeds on all nine jobs, independently verified,
including all three platforms, security, Linux package smoke and four Node versions.
This is source-tooling proof, not protected candidate or live release evidence.
See [bounded source review](windows-deployment-host-policy-review-2026-10-09.json).

### Current Windows exact permission-mask correction

The current protection audit admitted read/execute combined with generic or
unknown rights because it excluded only named low write bits. A shared pure
predicate now requires exact read/execute with optional synchronize in both root
and descendant rules. Three regressions fail before correction, including the
actual memory-only root predicate rejecting only five of nine weakened models.
All thirteen focused checks pass afterward; the final matrix rejects ten models,
including signed generic read, while retaining both valid values. Independent
exact-source and final test-delta reviews accept the change. Apply/recovery/CLI,
four-rule policy and schema2 remain unchanged. All107 final data-only checks,
seven verifier checks, platform/type/whitespace pass. No filesystem exploit,
live Apply, fixture, native/game action or frozen release qualification is
inferred. Scoped public documentation review also accepts the change.
See [source review](windows-exact-permission-mask-review-2026-10-09.json).

The six intentional public files are committed/pushed as
fa8193cd337e9d27ffa1b6235d8c31f22db0fd02; remote main matches. Exact-source
CI37962532435 main-push/attempt1 succeeds on all nine jobs, independently
verified at16:58:31UTC after the last job ends16:58:23UTC. Root watch exits zero;
all three platforms, security, Linux package smoke and four Node versions pass.
No native artifacts are downloaded, tag moved or candidate published. Earlier
private negative audits keep their original copied helper and are not repinned.

### Current Windows owner-right protection correction

The latest registered-task continuation completes the protected actual game,
all seven phases/seventeen manual checks, exact original placement, natural
exit/empty-job/raw drain/typed disposal and genuine schema8 as summarized above.
No current protection or native-file bytes changed during qualification.
Repeat only when candidate/controller/protection/input behavior changes, or a
different consumer candidate requires its own proof; do not replay this unchanged
pass for confidence or transfer it to final consumer/platform/notification claims.

### Historical Windows owner-right protection attempts

The preceding recorded Windows11 continuation was incomplete. It acquired the
current112 external-file holds before creation and revalidates them through five
actual mapped phases, with visible world, ordinary Friends open/close,
fullscreen, maximize/minimize restoration and title movement. The operator
misses resize/minimum/final phases and lets the existing deadlines expire;
the caller retains forced termination with no typed terminal. This is failed
QA execution, not an established product crash or passing schema8 receipt.
All7,877 candidate file hashes match afterward; OS execution absence does not
replace typed cleanup. The approved portable capture completes normally and
fully decodes. A compact captioned diagnostic preserves original pixels and a
same-recording visible-world ending, labels the missing work, and retains the
raw video and superseded caption draft. Other-host idle Steam is restored once.
A separate untouched ordinary-app preflight now exercises large width/height
changes through the native System Menu Size, direction-key edge selection and
one supported pointer-positioning input. Escape restores exact original geometry
for each axis. Pointer corner positioning alone does not acquire both axes.
That negative is retained; the app is closed unchanged. This is a prospective
finite input recipe, not game minimum/client/DPI qualification. Before another
changed live attempt, finish the actual-game Limited-task actor and bounded
command/stream/lifetime integration: the current private Windows11 driver is
direct-spawn, just as the separate Windows10 route lacks a game task actor.
Observed Limited tokens do not substitute for the required task transport;
the resource-only task pass is not game admission. Preserve bounds and existing
locks/token/source checks; do not replay incomplete proof for confidence.
No publication or deployment.

The earlier actual protected consumer run completes naturally: all seven
owned phases, root exit zero, empty job, full raw-stream drain, final held-DACL
observation and clean typed resource disposal. The private CLI previously waited
on stdin after its worker died. An exit watcher corrects that lifecycle; independent
review additionally finds and fixes unbounded error notices and discarded stop
errors. Both memory-only regressions fail before and pass after correction.
The CLI now advertises the exact phase names and retains its full outcome.
Final87 source/pure/parse checks and exact-source review pass.

Two earlier incomplete game runs remain unchanged: outer-deadline hard kill without
typed completion, then an operator's invalid phase name followed by successful safe
stop/cleanup. The final natural run retains fourteen original screenshots and
fourteen of seventeen manual observations. Cursor/corner/continuous-flicker grades,
external runtime trust and schema8 integration remain unqualified. Window sizing
reaches the real minimum and keyboard reversal returns near, not exactly to, the
initial geometry. Other-host idle Steam state is restored and target Steam survives.
The exact data-only raw-log predicate rejects that final geometry mismatch;
the unfiltered stderr matches only its two allowed vendor startup messages.
This is an operator QA-restore defect, not established product regression.
Independent data-only review reconciles all retained caller/input/sidecar pins,
normal-package metadata and actual pre-resume/final protection predicates.
Complete every-module audit and later runtime predicates remain unfinished;
the geometry rejection is not bypassed to create a receipt.

A separate private closed external-file observer now derives112 exact native
paths from the seven retained phases and holds their full identities, streams
and whole-file hashes. Its first read-only pass completes eight embedded trust
observations, then stops before the ninth WVT call on catalog-name validation.
A targeted name-only query establishes a case-only `system32`/`System32`
normalization difference. The corrected predicate retains component, traversal,
namespace and file-identity restrictions; the preserved old predicate fails the
actual Core memory check and all29 focused checks pass after correction.
The changed-source full read-only pass now completes all112 current Windows
policy observations:90 embedded and22 catalog, code-signing EKU on every signer,
final same-held-file verification and typed clean disposal, zero exit and empty
stderr. Earlier failure and diagnostic records remain unchanged. This is current
held-file trust only, not retrospective mapped-game qualification. A future
game owner still must acquire these holds before creation and retain them through
the existing phase-binding and cleanup window; visual/schema8 and final
production/device/video gates remain open. No package is published.
Reuse the completed lifecycle evidence; no unchanged replay or larger bounds.
This older-game QA assembly is not a final consuming-game candidate or publication
approval. Full platform/gameplay/desktop-notification video and production gates
remain separate. Earlier source-only/no-game statements below are historical.

The scoped preparation blocker is now cleared by a corrected actual attempt.
A readonly diagnostic locates the sharing rejection at the public helper's
temporary-to-final evidence rename, after its audit. Omitting only the optional
evidence path completes both audits under held inputs alone and then with the
same candidate locks/recovery handles; both honestly report the original
unprotected policy. No permission mutator runs in those diagnostic cases.
The initial diagnostic root-normalization failure remains retained separately.

The private caller now keeps actual typed audit observations in raw worker
stdout and creates immutable evidence copies in the parent only after validated
successful worker exit. They are parent-created copies, not helper-created
evidence files. Exact final source review accepts the minimal delta; all76
focused source/pure/parse checks pass. The subsequent43-second actual scoped
attempt passes all8,877 held permission readbacks, both unchanged canonical
Audit records, sealing with zero recovery capabilities, disposal and empty
cleanup errors. Independent raw/source/command/parent-copy reconciliation passes. Original
four failed attempts remain unchanged; the public helper and frozen bytes are
unchanged. Reuse this protected QA copy, never replay the unchanged preparation.
This completes copy preparation only: no game/native candidate execution,
current runtime/UI/schema8 or different production-candidate qualification.

The maintainer has now answered the scoped temporary-copy protection request.
Four distinct changed-source attempts are retained. The first stops before
imports because the cold host has no autoloaded path command; the corrected
bootstrap uses the ordinary runtime path API. The second reaches the captured
preparation but classifies the Windows permission utility as a document;
read-only command classification identifies a process-local extension list,
corrected without global environment or policy changes. The third reaches the
utility and rejects a sharing violation. Both later failures verify restoration
of all8,877 original descriptors and dispose both owners without cleanup errors.

The fourth uses the existing captured handles and DACL-only setter under the
unchanged four-rule policy, readonly tree locks and rollback/sealing sequence.
All8,877 canonical/identity/original-owner-group readbacks and final tree check
complete. The separate public Audit callback then rejects a sharing violation
before sealing. All8,877 original permissions are again verified restored; both
owners dispose and cleanup errors are empty. The exact audit suboperation/file
and responsible process were not retained, so the callback boundary is the
supported finding, not a demonstrated foreign-process or specific API cause.
Original failed records and their conservative partial-protection flags are
unchanged. That fourth attempt is a failed preparation, not launch proof; the
separate corrected fifth pass above does not rewrite it.

Final exact-source pre-use review accepts the retained-handle implementation;
seventy-three source/pure/parse checks pass, but do not erase the actual failure.
Do not repeat the unchanged failed attempt, drop readonly locks, widen rights,
change security policy or transfer this optional older-game QA assembly to
another production candidate. The audit integration is now corrected as above.
The reply authorizes only the temporary copy,
not game launch or deployment. Earlier source-only/unanswered-approval notes
below are historical and superseded by these actual observations. No candidate
native code, installed game or frozen release binary changed or executed.

A private preparation-only recovery component is now implemented, but uninvoked.
It would retain original root/descendant DACLs and protection flags through
non-inheritable read-control/write-DACL handles alongside readonly tree locks,
restore parents before children on rejected Apply, and close every recovery
capability before exposing a sealed readonly preparation. Independent initial
review found generic-write/all admission and an unrecoverable partial-close
finalization. Both are corrected: exact read/execute with optional synchronize,
and explicit irreversible finalization with retryable remaining closes and no
rollback promise afterward. Five source/memory cases pass on Desktop/Core,
including192pure state assertions per host. Corrected independent exact-source
review accepts both fixes within the preparation contract. Retried sealing relies
on the prior canonical ACL observation, not a fresh audit or continuous guarantee;
the separate current ACL audit remains before game admission. This does not
exercise capture, Apply, Restore, close-failure injection,
game/controller, current protection or release proof. Scoped copy protection
authority remains unanswered; process death can strand a partially changed copy.
Original/frozen inputs and spent historical tests remain unchanged. No permission
change or native candidate execution has occurred.

The same private component now sequences one captured Apply/audit/seal with
original-plus-recovery error ownership and pre-finalization rollback only.
Main review caught callback reentry through reentrant Monitor locks; callback-phase
instance operations are now denied and only the orchestrator's own transitions
are allowed, with both flags reset in finally. Six source/memory checks pass on
Desktop/Core, including eight sequence models and eight empty, constructor-free
owner checks per host. Independent final exact-source/test review accepts the
guarded delta within its source-only contract, not real handles, close faults,
cross-thread completion or live Apply. The preparation driver below now wires
pinned callbacks and bounded worker control in source; scoped authority and
actual operation remain absent. No live operation or protected
launch is inferred; preserve the separate fresh ACL gate.

A separate private preparation-worker self-job lease is implemented but uninvoked.
It retains an unnamed non-inheritable kill-on-close/active-four job until worker
exit, uses a one-shot timer and observes only the current sole worker. Independent
review caught a failed timer constructor leaving apparent deadline evidence; public
observations now require an armed timer and completed attachment. Five source/pure
Desktop/Core checks and final review pass, including32memory state combinations.
The timer is not an independent wall deadline; bounded parent control is still
required. Actual attachment, child termination, callbacks, scoped authority and
candidate protection are unproved. This active-four lease is not the game's
separate active-thirty-two job. No candidate/helper/resource fixture is replayed.

A private one-shot preparation parent/worker driver now binds the exact current
public helper to the separate recovery and preparation lease. Main review fixes
mode-label mismatch, stale script exit state and wrapped recovery-owner loss.
Independent review finds missing actual executor-PID binding and a final-newline
path alias; both are corrected before use. All seventeen combined source/pure
checks pass, including inert parsing/compilation, synthetic callback exit cases
and an empty constructor-free owner model. Final exact-source review accepts the
driver with no residual actionable issue. No live job, recovery handle, Apply,
Restore, permission change or candidate launch occurred. The existing scoped
copy-protection reply remains required; the CLI/request is not authorization.
Hard worker death can strand a changed copy, and parent filesystem I/O is not
independently wall bounded. This is not the full game controller or live proof.

Runbook reconciliation finds that the private fourteen-variable baseline lacks
the required ordinary Friends QA menu and overlay snapshot settings. An explicit
sixteen-variable proof environment/factory now adds only those two fixed values;
the baseline factory and all fourteen normal values remain unchanged. A new pure
missing-method test fails before correction and passes afterward with six invalid
profile negatives. All forty-two combined source/pure checks and independent
exact-delta review pass. Retained old source/observations stay unchanged; only
prospective uninvoked input pins move to the new core. Managed candidate source
supports the settings, but no menu, snapshot, constructor, native or protection
operation is observed. The future proof controller must use the explicit proof
factory and actual visible-menu input; scoped human authority remains unanswered.

The private held-tree component now has the missing current-DACL snapshot adapter:
existing readonly handles, bounded descriptors, root and exact descendants only,
full identity/content checks around the scan. Static intake reuses the unchanged
canonical permission predicate and emits observation-only evidence. Independent
source review catches dropped allocation ownership and masked original errors on
failed release; retained cleanup ownership, blocked requery and retryable disposal
correct both. Fifty-one combined source/pure checks and final exact-source review
pass. No native descriptor query, permission change or candidate launch occurs.
This is not effective-access, continuous protection or a completed controller.
Use a freshly observed caller identity before creation and resume; finish the
single-owner runtime/UI/schema8 wiring and obtain the existing scoped reply.
Spent proofs and frozen artifacts remain unchanged; no further fixture is needed.

The separate private single-owner run component now connects the held tree,
fresh context/protection/signature observations, explicit suspended proof factory,
one resume attempt, seven stable phase records and natural-exit/ordered cleanup.
Independent review finds returned records exposed mutable internal evidence;
detached bounded snapshots correct it after both managed-host regressions fail.
Six owner checks and fifty-seven combined source/pure checks pass, with final
exact-source review accepted. Existing implementations/frozen artifacts remain
unchanged; no tree/game constructor or native query runs in the new coverage.
At that component checkpoint caller/parent admission and retention, external
runtime trust, supported manual UI/capture and schema8 integration were incomplete. External module observations
stay explicitly unqualified; the component grants no launch or release approval.

The existing-host private caller now stages and holds exact admission source,
dependencies and caller provenance before importing validators. It reconciles
metadata/package/plan, retains detached PID/hash/sequence/terminal records and
uses bounded cleanup. Review corrections cover worker ownership, pipe errors,
mutable inputs, short writes and partial-failure raw byte counts. Twelve focused
and sixty-nine combined source/pure/parse checks pass; final exact-source review
accepts the bounded contract. No worker, protection or candidate operation runs.
At that source-only checkpoint the scoped copy-protection reply was unanswered
across three consecutive goal turns. The later direct reply and failed actual
preparation above supersede that approval blocker, not the separate actual
external/runtime/manual/schema8 and full consumer release gates. Source checks,
CLI flags and requests are not consent or live receipts.

Source review found that the three-rule ACL checker omitted the owner's
implicit permission-changing right. A read-only in-memory AccessCheck with
the current Limited token confirms that the old descriptor grants WRITE_DAC;
the added OWNER RIGHTS read-control-only rule suppresses that grant. The
tooling correction now requires four exact root/inherited rules,
effective descendant propagation, and a fresh WRITE_DAC-open denial in its
owned-text-fixture self-test. Schema2 explicitly does not attest the parent
namespace or mapped-image/module identity. The frozen tag and artifacts are
unchanged; no candidate protection or native launch occurred.

The deployment consumer also accepted only ok/writeProtected booleans from
older three-rule helpers. A separate pure validator now requires typed schema2,
four root/canonical rules, OWNER RIGHTS confirmation and valid descendants.
Its synthetic negative fixtures reject missing/type-invalid/legacy reports;
independent review also caught and corrected PowerShell array-kind admission.
The corrected consumer self-test passes its actual pure predicates and owned
activation/rollback fixture under the unchanged normal policy, with no new
fixture remaining. It exits before protection, elevation or deployment.
The frozen schema8 receipt and publisher have no ACL input; separately retained
current protection, Limited-token and namespace/image evidence still precedes
actual-game qualification. No frozen tooling epoch is silently upgraded.

Two owned-text-fixture tests failed recovery, including four direct
SetSecurityInfo access-denied results. Preserve both failed records and their
retained protected fixtures. The first prematurely printed passing line is
not whole-test success; source now prints success only after strict cleanup.
The single-factor correction adds READ_CONTROL to saved pre-protection recovery
handles only; the fresh WRITE_DAC-only denial probe, restore API/flags/order,
Limited token and execution policy remain unchanged. Independent exact-source
review and all100 data-only package/epoch/protection cases plus seven verifier
self-tests pass. A fresh normal-policy owned-text-fixture test now passes the
four-rule audit, data-write and WRITE_DAC-open denials, retained read access,
all four descriptor restores and strict cleanup. Independent absence verification
confirms its cleanup. This proves this host's recovery correction, not the API's
internal mechanism or candidate protection. Do not repeat either unchanged
failure or this unchanged passing fixture, use filesystem-incompatible
SetKernelObjectSecurity, elevate implicitly, or infer a candidate pass from
these fixtures. See `WIN-CANDIDATE-OWNER-RIGHTS-001` in the findings ledger.

Platform/type/whitespace checks pass. Full native tests and local package smoke
were not run; the local smoke route specifies an execution-policy bypass and
is not substituted for the normal-policy fixture proof. Fresh exact-committed
source CI and its Linux package-smoke gate remain required before accepting
this source-tooling slice. The seven reviewed files are now committed/pushed
as46ad717bf9ea222c3c2c2d8d8fc896b67497ffa2; remote main matches exactly.
CI37890628159 is terminal success on all nine jobs, including all three
platforms, dependency security, Linux package smoke and packed Node18/20/22/24.
Root and independent review verify the exact main-push SHA/attempt1/canonical
workflow. This is source-tooling proof, not a current protection or native/device
receipt. No candidate rebuild, retag, publication or consuming-app pin change.
The independent Windows10 source-only follow-up found one additional root-rule
predicate gap: protected inheritance does not establish absence of effective
inherited root-only permissions. The follow-up requires every root rule and
inheritedCount0, with a pure memory-descriptor negative and matching typed
deployment intake. The new source checks fail twice before correction and
all seven pass afterward. Independent exact-delta review finds no actionable
issue. One changed-audit normal-policy run passes the actual memory predicate,
canonical data/permission denials, recovery and strict fixture cleanup; the
matching deployment record/transaction fixture passes too, with no new fixture
remaining. All101 data-only cases and seven verifier self-tests pass. The six-file
follow-up is committed/pushed asab7dd320b6aaf96e0e774cbda4f6280948d55dbc;
remote main matches. CI37892675620 attempt1/main push/canonical CI is terminal
success on all nine jobs, independently confirmed, including all three platforms,
Linux package smoke, dependency security and packed Node18/20/22/24. This is not
a demonstrated NTFS bypass or passing live QA. Frozen tag/artifacts are unchanged.

### Historical Windows resource-only task transport

A private actual-game manager/controller integration is now implemented. One
literal hash-pinned source cohort supplies in-memory imports, compiled peer/channel
bytes and retained source inputs. Actual task XML/COM policy, returned instance,
held actor/token/image and separate raw streams precede caller admission. The
consumed-control handshake prevents buffered input loss; guarded sinks and a
separate exact-definition/instance recovery preserve ownership after controller
termination. Five independent integration/default-readback findings are fixed
and source accepted; twenty-three focused cases do not establish native behavior.

The corrected policy subsequently passes actual registration/readback, returned
instance and held actor/image/token association, command consumption, seven game
phases and separate raw-stream/natural-exit cleanup. The owned task is removed;
independent raw record/stream reconciliation agrees. EnginePID is observed, never
assumed to alias the actor; the generic relay membership flag is not promoted.
This is the actual-game transport used by the genuine0.4.12 library proof above,
not Windows10 execution, a new consumer production candidate or notification proof.

Its first actual registration attempt stops before task execution or game creation:
Windows stores the unified-engine setting as true despite the proposed false.
Both saved XML and effective COM observations agree; the owned never-started task
is removed and original failure records are retained. The prospective policy now
explicitly requires the observed true setting, without changing any identity,
trigger, restart, privilege or deadline. Pre-start cleanup no longer attempts a
nonexistent held peer wait. Fifteen changed source checks and narrow independent
review pass before the changed actual attempt. No game or recorder starts in this
preserved failure; it is not retroactively relabeled as the subsequent live pass.
The source-only absent-manager statements below are historical.

A separate private actual-game task source slice is now implemented but uninvoked:
closed declaration/readback policy, fixed old-worker generation, held actual peer
identity and three separate raw streams. Independent initial review finds the
actual Settings projection admitted disabled/non-terminating/idle-restarting
tasks; full declared/effective field policies and negative models correct it.
Source review also keeps input EOF separate from output drain and retains failed
cleanup ownership. Exact review then finds a nested-worker script-counter scope
defect, relay-failure cleanup bypasses and actor cleanup stopping on first throw.
Same-scope invocation, a common unsuccessful-relay cleanup path and aggregate
all-resource disposal correct these. An actual-host inert counter reproduction
fails before and passes afterward; the emitted-finally fake-close model attempts
all six resources and preserves both errors. Fifteen source/data/parser/compiler/memory checks pass;
existing hosts compile declarations only, with no native method, pipe, task or
game operation. Exact correction review confirms the three earlier fixes, then
finds a late peer publication after terminal disposal. Serialized post-await
peer acquisition/publication and terminal disposal correct that ownership race;
narrow exact-source review accepts the correction, with no actual native race exercised.
The registration manager,
truthful actual task association, controller adapter and bounded stop/removal/
stream lifetime are still absent. Do not claim this slice completes the required
game task, qualifies a platform or supplies a receipt. Existing caller/game
deadlines, source holds, frozen bytes and original failed records stay unchanged.

A private consumer-QA resource prototype now passes a real current-user
InteractiveToken/LeastPrivilege on-demand task, using only the existing signed
Windows system command processor. Its actual actor is Limited/Medium in the
expected session; distinct raw stdout/stderr retain both exact sentinel byte
streams, the expected nonzero exit propagates, and the owned task is removed.
Independent source and retained-result reconciliation agrees. This is transport
proof, not candidate, game, mapped-module, device or notification qualification.

Five distinct failed prototype records remain retained: inherited Core-versus-Desktop
module selection; a candidate-only hard-link restriction incorrectly applied to
the OS resource; byte-encoding declaration versus a CIM XML string; the COM
property name versus its XML element; and exported default-field normalization.
Corrected vendor-manifest selection preserves normal authorization. The OS-only
resource read does not change candidate single-link requirements. Retained-memory
XML registration and closed actors/triggers/settings remain mandatory, with no
automatic retry or maintenance setting. Omitted XML defaults require matching
authoritative Limited/Interactive/demand-start CIM values. A never-started task
left by failed-closed validation was separately removed after exact retained-spec
and full contract checks; its original failure was not replaced or passed.

Do not repeat this unchanged resource pass or any unchanged failure. The separate
guarded actual-game adapter is still absent: helper-specific retained locks and
suspended native-image binding are building blocks only, with eleven pins,
16-MB files, one process, five seconds and 4-KB streams. Ancestor locks alone
do not freeze unpinned directory contents. Preserve helper limits and spent
results; a game route needs its own reviewed closed candidate inventory,
namespace/image/module/token/protection, account/capture and exact-file
Microsoft/SAC bindings before execution. No native candidate, installation,
notification enrollment/send, security change or publication occurred.
See `WIN-STANDALONE-RESOURCE-TRANSPORT-001` in the findings ledger.

### Historical Windows held-tree component

A separate private consumer-QA component now passes one fresh owned-text
fixture after independent source review. It holds GUID/native ancestors and
files, requires full128-bit identities, clones the closed plan, hashes through
the same handles, and checks candidate-directory/file streams and exact inventory.
The actual fixture rejects writes, file/directory renames, wrong hashes, extra
files/directories and named file streams; failed-constructor handles release and
strict nonrecursive cleanup completes. The original failed stream-query record,
source and text tree remain retained. Directory EOF handling was corrected in
a fresh changed-source attempt; absent file records still fail closed.

Pure Windows PowerShell5 checks also accept the authenticated retained candidate
manifest without opening candidate files. This component is not a full launch
adapter or candidate qualification. Stream sharing is per stream and inventory
checks are observations, so current protection remains separate. Owned job,
suspended-image/module/token/SAC, account/capture and actual-game proof were
still open at that point. Do not repeat either unchanged text attempt or the
spent helper test.
See `WIN-STANDALONE-HELD-TREE-001` in the findings ledger.

Native-path reopening now additionally binds the same GUID/full128-bit identity,
size and hash, with one cached observer handle per planned file. A fresh text
fixture passes sixteen observations with one binding, rejects a different
same-byte file and a wrong query length, releases every handle and cleans up.
It is not an actual process-image or module observation.

A separate game-sized contained-session source core compiles under PowerShell5
and passes thirteen source/pure checks. Independent review corrected unbounded
observer acquisition, unrecoverable cleanup state and a repeated unstarted-sink
flush. The last issue fails in an actual own-empty-file managed fixture before
correction; a fresh changed fixture passes idempotent cleanup while still rejecting
unstarted or synthetically failed evidence. Preserve the original failed tree
and record. The core has never created/resumed a game process or started a pipe
reader. Its new owned-process/module phase observer retains child identities
through the final job snapshot and preserves failed-close recovery ownership;
independent review finds both corrected defects resolved. The observer has not
queried a game process. Controller/current-gate integration and actual contained-
game proof were still open at that point.

One separately reviewed full prepared-consumer file observation now passes all
7,890 files and 526,087,396 bytes: same held-handle hashes/full128-bit identities,
streams and closed inventory before/after two native-file reopenings, with
successful disposal and empty stderr in 7.1 seconds. Independent source and raw
artifact reconciliation agree. A temporary-base write-scope defect was corrected
before the single run. This is actual file-scale evidence, not observed process
images/modules or current protection. No result supplies Microsoft, gameplay,
video or publication approval; do not repeat this unchanged observation.

The same private creation/resume/job/raw-stream/exit/cleanup code now passes one
closed existing signed Windows system-resource fixture. Its actual root is
Limited/Medium in the expected session; two separate fifteen-byte raw streams,
the expected nonzero child exit, empty job, completed readers and disposal all
agree with independent source/artifact review. The resource path is fixed and
hash-pinned, and its bounded sentinel reader was corrected before use. No task
or game-specific constructor runs. That natural-exit observation does not exercise
overflow, actual game descendants/modules, protection, gameplay or notification
videos. Do not repeat the unchanged resource pass; complete the guarded actual-
game controller and current gates.

A distinct fixed system-resource loop now passes the actual ten-second watchdog
path. Independent pre-use review caught an early-exit false pass; a resource-only
live-root creation/membership witness immediately before the existing termination
request corrects it without changing game/natural defaults. The watcher observes
the matching live root at 10.011 seconds; forced exit, rejection of natural
completion, empty job, drained empty raw streams and disposal follow at 10.028
seconds. Exact source and retained raw evidence pass independent reconciliation.
This does not qualify a game or module/protection/account/capture boundary. Do
not repeat this unchanged deadline pass; finish the guarded game controller.

The new clean consumer's four vendor DLLs now pass one direct held-file Windows
embedded Authenticode observation: two Microsoft and two Valve signatures, each
with exact bytes, retained GUID/native paths, nonzero full128-bit IDs and root
volume/relative-path binding. Current WVT policy returns zero with RSA/code-signing
EKU. All7,877 files verify before/after; trust state closes, disposal returns,
exit is zero and raw stderr is empty. Independent retained-input/raw-record audit
agrees. Pre-use review corrects false signature-absence attribution, lost VERIFY
status during cleanup failure and generic-path intake;18source/pure/PowerShell5
checks pass. Standard revocation network retrieval and normal caches are allowed,
not disabled. Past Microsoft signer expiry alone does not contradict the observed
policy result; no RFC3161 detail or new expiry policy is invented. This is not
mapped-code/current-protection/Limited/SAC/gameplay or release qualification.
No SDK verifier or candidate/native/helper launch occurs. Historical source copies
and spent observations remain unchanged; do not repeat this unchanged trust pass.

A new private read-only controller/protection observation now completes on the
ordinary default Core host with its unchanged RemoteSigned policy. Its actual
worker is Limited/Medium in the expected session and SAC is On. The full clean
consumer ACL audit is negative: inheritance remains writable, canonical rules
are absent and every descendant fails the protected policy. The observer's zero
exit means successful retention of that negative audit, not protection success.
The earlier forced Desktop-host script refusal remains a separate failed record;
no ACL audit ran there. Independent pre/post-use reviews reconcile all retained
inputs, raw context, policy and audit. Twenty-one pure/source/ABI checks pass.
No protection or game execution occurs. Scoped protection authority and reviewed
recovery, controller/external-runtime/account/capture still preceded live
qualification at that point. Exact new-candidate SAC analyst review is now cleared as recorded
above. Do not repeat either unchanged
observation or transfer worker/fixture evidence to a game-child or release claim.

### Superseded frozen 0.4.11 preparation

Prepared stable 0.4.11 from the corrected committed input, preload and layout
source. The QA example moves to Electron44.6.0 to satisfy current source CI;
this does not upgrade a consuming application's production runtime. Preserve
the uncommitted native Linux controller prototype but exclude its lib.rs,
native.ts and new module changes from the release commit and artifacts.
Microsoft exact-byte review precedes any consuming application's Steam release.
New native artifacts require their own review and protected candidate-bound
four-case proof; prior 0.4.10 clearance and source CI are not transferred.
The newly reviewed formatter advisory also blocks the build dependency graph.
A scoped build-only sprintf-js derivative bounds only numeric precision while
preserving Get3, global-agent3, Roarr2 and the existing cache-policy repair.
The focused62 formatter/upstream/cache checks and lock audit pass. Current
source23053a9 passes all nine CI jobs and the four-job, three-target Release
preflight, including its Windows package gate. The initial Windows run converted
the new vendor source/tests to CRLF and failed both strict raw-hash assertions;
explicit LF attributes preserve the reviewed bytes without relaxing them.
The preflight Windows addon and matching PDB are retained and their debug ID
is verified. The independently downloaded canonical tarball and retained
Windows bundle also pass the publish verifier in verification-only mode.
The earlier preflight artifacts are historical, not tag-bound Microsoft/live receipts.
The maintainer subsequently approved version0.4.11 at23053a9 and renewed the
new-candidate unsigned, exact-file Microsoft-review release exception. Immutable
v0.4.11 now resolves to that exact commit locally and remotely. Its tag CI
37586960096 passes all nine jobs; tag Release37586960092 passes all four jobs.
The retained tag Windows addon is9286656bytes, SHA-256
ea6e9c5d4d6faaa6a4d557a787131a877fe8c21658a8659750ddd39b0a4830e6.
Its matching PDB SHA-256 is
09883554c2d099fb167b8f13dba95114124c35a1c1085810554a44721fc4a38e,
with verified debug ID27200b02-a373-4857-90ad-69479108dd6c-1.
The tag canonical tarball SHA-256 is
fb3544615ef5672c506d7645969e9aeb02a3c5247e70e04ef88a7e7ebe699d6a;
its retained Windows bundle is
1d98f3cd69476ac972623b8b9aa5800fee2cf6f51b8af2b2eea1ca4bb9c62094.
Verification-only publication validation passes; it performs no local native launch.
The exact tag addon and maintainer-approved developer statement were accepted
by Microsoft's Smart App Control submission portal after the maintainer approved
the CAPTCHA step. The immutable local artifact now has a retained private upload
receipt and tracking link. History initially gained exactly one new entry, status
Submitted, final determination Pending and no analyst comment. A later analyst
response confirms that all submitted files were not blocked by Smart App Control.
That exact-file SAC review is complete despite stale generic Pending labels; it
is separate from malware-table status and protected consuming-game proof. Its
displayed SHA-256 is the developer-text echo, not an independently exposed
server-computed digest. Exact retained addon bytes remain unchanged and have not
been locally launched as this candidate.
The maintainer now authorizes publication of the frozen0.4.11 package and the
consumer dependency update, subject to the existing release gates. Fresh GitHub
metadata confirms tag Release37586960092 and CI37586960096 succeeded for23053a9.
Verification-only validation again matches the canonical tarball, retained bundle
and package audit. No matching0.4.11 schema-7 live-proof receipt was found in the
retained release evidence, and the protected publisher has no configured proof.
Earlier0.4.10 and schema-4 receipts do not bind this candidate. No publisher was
dispatched, package published, or consuming-app pin changed.
The maintainer approved an isolated Windows QA handoff for the four cases.
That host now verifies a full OS reboot and current desktop-app version, but
native capture still fails after the single permitted fresh-selection recovery.
Its ordinary application launch/window inventory works; a separately approved
desktop image is diagnostic-only, not native-controller/game proof. No further
blind reboot or unchanged capture retry is justified. A second host recovers
capture of its recorder after one supported foreground recovery; the initial
wrong-surface image is invalidated. Recording, actual game capture and every
live case remain unproved. Protected actual-game consumer/Limited-route,
executable review and cross-host Steam isolation remain prerequisites.

A data-only reproduction found that schema7's consumer check admitted altered
producer JavaScript and a missing preload when version/native3 still matched.
The local schema8 repair binds every normal-install file and exact metadata to
the canonical TGZ before and after evidence validation, then independently
recomputes that binding and reconciles native3 in configurator/publication intake.
Bounded in-memory archive inventory rejects links, portable collisions, truncated
bodies, incomplete end markers and data after EOF; no mutable extraction is used.
The copied checker includes the exact locked upstream tar bundle and license.
Its isolated synthetic self-test needs no repository dependency resolution.
The frozen0.4.11 TGZ remains89files/35925686content bytes, fingerprint
67b39b8862fa5923a8e5447dad5ee43d8b4c7bdac621f70f957924e45e407669.
This read-only inventory is not consumer verification or a live receipt.
The maintainer-approved scoped checker/tests/docs repair is pushed as449dc38,
excluding the native prototype, private artifacts and unrelated cache evidence.
Its exact-source CI37734552772 ends with Windows/macOS publisher self-test
fixtures using OS temporary-directory aliases rather than physical paths. The follow-up
canonicalizes only that owned fixture root; production link rejection stays
intact. The new cross-platform alias regression and all32 binding cases, full
data-only Windows package-gate checks and whitespace checks pass. Independent
actual-source testing reproduces the original failure and corrected success.
No local native tests, package smoke, build or new real receipt was run for this
repair. Exact-committed-source CI, including package smoke, remains a source
gate; it does not qualify a device or retrofit the frozen candidate. Linux and
dependency audit pass; package smoke stops at the latest-Electron gate because
the QA example is44.6.0 while current stable is44.7.0. A separate QA-example-only
update decision is pending; the frozen bundle and consumer runtime stay unchanged.
The reviewed fixture follow-up is pushed asaeac5cf with remote hash verified;
exact-source CI37735728865 results are recorded below. Its separate latest-
Electron failure is not permission to restart the run or transfer platform proof.
Independent review findings on archive termination and redundant consumer
payload rereads are corrected. A final independent13-case synthetic archive
matrix passes, including valid PAX/GNU long paths and empty files; no residual
actionable finding in the reviewed delta. Source anchors are binding helper
4d5d231b5573befd1088c12f76cccfbf2654a36daaa1317eff6962983668c457 and
receipt generator5f0ac9baadd708d1ed3cc395e41e9930feff65a7d9cfac530753a5d9821f9b2a.
This remains source/offline proof, not runtime qualification.
The immutable tag's generator/publisher remains schema7. Local schema8 source
does not retrofit that workflow; do not retag, replace frozen bytes, silently
reuse schema7 proof or claim publication readiness. Maintainer source/tooling
epoch reconciliation is needed before protected live qualification/publication.
See `WIN-CONSUMER-PACKAGE-BINDING-001` in the findings ledger.
CI37735728865 is now terminal: Windows, macOS, Linux and dependency audit pass;
only the separate QA-example latest-version gate fails and Node matrix is skipped.
The maintainer now explicitly approves the workflow-only split, review, commit
and push. Local corrected publication source pins immutable tooling dispatch/
workflow/checkout independently from original candidate Release/source/CI. It
checks canonical workflow/repository/ref-name/SHA/status/attempt evidence before
dependencies and artifact download, peels annotated tags and rechecks before
publication. The actual publisher additionally rejects a candidate audit whose
full source SHA differs from the explicit approved candidate pin. Source-binding
snapshots must be retained successfully before npm publication; a third fresh
continuity check follows retention. OIDC identity variables and protections are
unchanged. All62 epoch regressions and previous32 complete-package cases pass;
the actual verifier self-test rejects a mismatched source pin. Independent
same-epoch proof also passes. Independent final source/docs/retention review
finds no residual actionable defect in that delta; the original tag-ref evidence
limitation below remains open. All94 data-only tests/self-tests, three workflow/
support invariants, parsed workflow/ten-input limit and whitespace checks pass.
GitHub REST bare/short-ref metadata does not independently attest a full original
tag ref; do not turn an ambiguous same-named branch run into tag-push proof.
Genuine original event/checkout evidence remains an operational prerequisite,
as does an explicitly approved immutable tooling tag with exact-source green CI.
No environment/OIDC change, new tag, dispatch or publication occurs.
The approved ten-file source slice is now committed/pushed72f0198 and remote
main matches exactly. CI37737891233 is terminal: all three platform jobs and
dependency audit pass; only the known QA example44.6.0 versus44.7.0 latest gate
fails and the Node runtime matrix is skipped. No rerun was dispatched.
Fresh read-only original CI37586960096 and Release37586960092 checkout logs
independently show the pinned first checkout action fetching/peeling/checking
out refs/tags/v0.4.11 to exact23053a9, before repository code or dependency setup.
Root verifies Windows-check job112679214698 and package-gate job112681206675;
independent review verifies distinct security/prebuild jobs. Both original runs
are successful push/attempt1 in the canonical repository/workflows. This closes
their original checkout namespace ambiguity, not signed event, native/live
qualification or future tooling-tag proof. Frozen v0.4.11 still resolves to
23053a9. No new tag, publication or candidate bytes were created.
The maintainer subsequently approved the QA-example-only Electron44.7.0 update,
tests, commit and push. Exactly two metadata files changed: the example pin and
the lockfile's matching workspace/package version, URL and official integrity.
All other lock records, dependency shapes and library/runtime pins are unchanged.
Normal scoped dependency reconciliation with scripts disabled updates one package;
the version/latest guard, derived Windows ASAR fixture, supported-target policy,
zero-vulnerability lock audit, all94 data-only package/epoch tests and package-gate
self-tests pass. Independent review confirms exact scope and unchanged frozen
addon/TGZ/audit/helper/receipt pins. The approved two-file slice is committed/pushed
7aac1c0; remote main matches its full SHA. Unrelated prototype and documentation
hunks remain unstaged. Fresh exact-source CI37748229914 completes successfully
on all nine jobs: Windows, Apple Silicon macOS, Linux, dependency audit, full
package smoke and Node18/20/22/24. Primary watch and independent final API metadata
verify attempt1/main push/canonical CI/exact full source; Windows completes last
at08:15:30UTC. This is a new push run, not a restart of terminal earlier runs.
Local frozen native loading,
prototype builds, full native Windows package smoke and live QA were not run.
That publishing-tools tag and its successful tag-push CI now exist as recorded
above. The subsequent normal-release decision supersedes its publication path;
no protected publisher was dispatched and no package was published.
Fresh private consuming-game data preparation now provides a normal-directory
container with all 89 canonical package files. Two independent source reviews
corrected temp/privacy checks, source pinning, omitted physical dependencies and
mutable archive reads before the single preparation. Game headers/bodies derive
from one pinned archive buffer; an independent reconstruction verifies all 7,890
output files and unchanged original inputs. The runtime, game code, assets and
original metadata are unchanged; the separately bound package is 0.4.11. Two
diagnostic opt-in markers are omitted only in the copy, with other physical
dependencies preserved. This is older-game QA preparation, not current production
assembly or a passing launch. The private receipt remains unqualified and no
candidate native code has executed. Its inherited writable ACL is not a protected
boundary; exact executable/native review, scoped protection or equivalent audit,
Limited route, account isolation and control/capture still precede the four cases.
Reuse the retained prepared container rather than recreate unchanged staging.
Shipped consumer runtime and
all Microsoft-reviewed frozen bytes remain unchanged and separately unqualified.
No local native prototype build is used as release evidence. No consuming-app
deployment or Steam promotion is authorized by this publication decision.
Normal signed gates remain intact; this exception is not an Authenticode claim,
old-clearance transfer, QA-review-package promotion or security-setting bypass.

### Retained unqualified Linux controller research

A new controlled Linux discovery comparison narrows the consumer's cold first-
stick failure to an upstream virtual-device grouping defect. The actual tagged
Chromium factory gives different virtual input parents the same prefix;
`GamepadDeviceLinux::IsSameDevice` then aliases them and the last opened joydev
descriptor replaces the earlier one. An isolated actual Electron44.4.5/
Chromium152.0.7977.130 window on Deck, with Steam, Bridge and consumer code absent,
confirms loss of one of two kernel-uinput virtual controllers. Both kernel axes
change, but only one virtual browser slot remains responsive. The lost controller
works after a singleton reconnect. A display-on repeat preserves the failure;
the earlier DPMS-off sampling caveat is retained. Physical built-in input was
not actuated, and this does not qualify every consumer startup failure.

A small upstream source trial keeps virtual input parents distinct and passes
the failing-before invariant while preserving physical USB joydev/evdev/hidraw
pairing. It is not applied to a shipping runtime. Chromium main still uses the
same prefix operation; Electron44.5.1 pins the same Chromium version, so a blind
upgrade is not established as a fix. The private probe and both virtual devices
are retired; the installed consumer was untouched and Steam stayed closed.
See `LINUX-VIRTUAL-GAMEPAD-COLLISION-001` before another live admission trace.

Next repair choice is pending: an owned Linux native controller/emulation
backend, preserving exact identity, custom layouts, non-Steam browser devices,
deduplication and physical held-input quarantine, or a private patched Electron
runtime followed by a full candidate-bound retest. No runtime/source transport
is enabled by this evidence. The committed capture prototype is not wired into
the Electron input service. Keep the unresolved native gameplay prototype off,
and do not change global udev rules, player bindings or browser privacy gates.

### Earlier consumer admission evidence

A fresh private consumer pass on actual Deck Game Mode admits an additive,
exact-version QA chord contract. Ordered Control/Shift/terminal bindings now
reach all fourteen action terminals, with cursorless shell/world entry,
acknowledged Menu-to-Gameplay handoff, hotbar changes, trigger-modified mirrors,
bags/top-bar entry and ordinary gameplay. Consumer and host release ownership
distinguish synthetic focus cleanup from real neutral; all-terminal offline
regressions pass. Production capability/defaults remain unchanged and the native
identity/deduplication prototype remains disabled. These results do not qualify
built-in HID, every gameplay semantic action or populated items. A subsequent
matched virtual-pad run proves one ordinary overlay held-direction quarantine
and neutral/fresh-press recovery, not the complete terminal/device matrix.

Actual stick activation admitted a standard Chromium slot and moved the world.
The earlier empty-pad observation was not a proven absent analog provider.
Admission also changed consumer prompts from ABXY to positional arrows. The
consumer repair queries exact handles only for native identities and uses
bounded standard raw-family fallbacks otherwise. Actual changed-byte Game Mode
proof identifies Valve's virtual Xbox emulator (28de:11ff), retains ABXY after
stick admission, and retains it through disconnect/reconnect with a changed
Chromium slot. Unknown/nonstandard devices remain positional. Exact identity
regressions reject unrelated Steam controllers sharing a numeric slot. Startup
SDK hints and emulator labels do not qualify underlying hardware or arbitrary
custom remapping. Never match these namespaces numerically or suppress raw pads.
See `DECK-CONSUMER-CHORD-ADMISSION-001` and `DECK-CONSUMER-PROMPT-NAMESPACE-001`.

Another confirmed generator defect inverted physical Start/Menu and Select/View.
Valve's installed templates identify button_escape as Start and button_menu as
Select. The generic generator now uses menu/view respectively, with both analog
and digital source-profile tests for all sixteen controller types. A consumer
canonicalization against its older pinned package is idempotent with this
corrected generator. Matched private revision 2.4 emits the correct physical
commands on actual Game Mode; corrected virtual X/Y helpers use kernel xpad
letter aliases rather than misleading geometric aliases. See
`INPUT-LEGACY-MENU-VIEW-001`. The library source is committed for source push;
no corrected npm package has been published or repinned.

Original installed objects, symlinks and modes were restored exactly. Owned
input, inhibitor, capture, server and debugger resources are stopped; Wayland
Desktop, closed Steam and display-on state are verified. The raw video fully
decodes, but older capture metadata lacks encoder-EOS attestation and late
markers fall outside its duration. The edited diagnostic excludes those markers
and labels a separate passive visible-world ending; it is not a release receipt.
New captures observe encoder EOS and fully decode. A short edited follow-up
uses a same-recording visible-game ending, not substituted pixels. Consumer QA
helpers now fail missing EOS and safely resume an exact interrupted restore.
No binding reset, global keymap change or publication occurred. Do not
repeat the unchanged black text-dialog experiment or suspend without a wake path.

Next consumer scope: RT still defaults to a mouse click. A new typed
selected/nearest visible NPC route reuses range/dispatch and GUI ownership. On
actual Game Mode with a private trigger-emulation layout, RT opens one nearby
NPC window after browser stick admission, stays quarantined across dialog close
while held, and reopens on neutral/repress. The first immediate RT sample had no
browser pad/action; its initialization cause is not established. Chat correctly
owns RT but exposes keyboard-emulated Back being swallowed by native text.
A matched QA-only terminal reservation now retains ignored holds until release,
and separates cleanup-only history from unreleased state. Independent held/focus/
target/history regressions pass; repaired text bytes still need device retest.
Legacy-only admission remains gated because its older reset/neutral path can
spill held input into gameplay. Shipped defaults are unchanged. The short video
preserves failures, uses a same-recording visible-world ending and fully decodes;
late markers outside the source duration are excluded. The original tree and
Desktop/closed-Steam baseline are exactly restored. See
`DECK-CONSUMER-CURSORLESS-NPC-001` and `DECK-CONSUMER-TEXT-BACK-001`.

### Earlier transport diagnostics

The latest controlled Game Mode diagnostic distinguishes configuration identity
from emission: unique native Gameplay probes have a bound origin, the current
set, revision 2.3 and SDK down/up on an injected Xbox-compatible device. F19
emits no renderer key; a fresh candidate with Ctrl+Shift+F7 emits trusted keys.
Held F7 generates multiple downs with `repeat=false`; Shift and Control release
before F7. Consumer admission must latch the terminal key until its release.
This probe adds a native Gameplay action and performs diagnostic SDK reads, so
it does not qualify unchanged legacy defaults, built-in HID, modifier overlap,
native deduplication or a release. Original installation and Wayland/closed-Steam
state are restored. See `DECK-GAMEPLAY-CHORD-DIAGNOSTIC-001` before a live rerun.

Qualify the local Electron input lifecycle correction; it is not published.
Renderer requests and their coalesced MessagePort frames now retain an optional
correlation ID. A stale pre-focus frame or failed completion cannot retire a
newer request. Gamepad-only preloads invalidate on browser focus, visibility,
freeze/resume and a producer context epoch. A matched refused poll also clears
cached held actions, even without a consumer-specific context message.
A matched new-epoch frame rejected before separate context IPC now clears the
old cached held state too. Unmatched stale replies still cannot clear a newer
cache or retire its request. Eight tests execute the actual compiled service and
standalone preload together; all pass. The advanced service preserves legacy
manual scheduling by default and honors explicit false; managed connectActionInput
defaults to strict correlation. Renderer-owned advanced consumers must explicitly
opt into correlation. Manual/non-correlated mode lacks strict stale-frame proof.
The current Windows JavaScript suite is 495 tests: 492 pass and three existing
skips. Full npm/native tests (101 native
pass, 13 hardware ignores), platform/type/API, native format/check and whitespace
pass. A fresh Linux source fixture with the current JavaScript/template and
recovery notes passes package smoke using a retained Linux native payload only
for package loading. That is not new native or candidate-bound live proof.
Old request/bootstrap forms remain accepted, but a mixed old non-correlated producer cannot provide
the new strict stale-frame guarantee. Consumer rollout must pair matching bytes.

An extended actual Deck Game Mode consumer pass used private current JavaScript
plus the separately identified Linux key addon below. Controller-only shell
navigation, cancellation, scrolling, reconnect and ordinary overlay recovery
worked. Legacy gameplay delivery remained unqualified for injected generic and
Xbox-compatible profiles. A full-screen native text request showed black pixels
and later left action data inactive until app relaunch; ordinary overlay-only
recovery passed separately. Missing callback evidence is not cancellation proof.
See `DECK-NATIVE-TEXT-UI-001` and `DECK-VIRTUAL-PAD-LEGACY-001`. Real built-in HID
and suspend/resume remain open. The consumer also fixed and device-tested its
separate missing loading-cancellation UI. No user binding or published byte
changed. Exact original installed files/modes were restored and temporary
input/debugger/client-serving state was removed. Plasma Wayland Desktop and the
closed Steam baseline were verified after the session switch.

### Settled Linux extended-key correction

A later private consumer QA assembler accidentally reused the published old
Linux addon while updating its archive and JavaScript. That run's negative
stock-map result is not a regression against the corrected addon below.
With the intended unpacked native hash and ASAR integrity metadata verified,
the corrected private candidate again delivered trusted F19/F20 gameplay keys
and consumer UI actions on actual Game Mode. The consumer now gates swaps and
launches on explicit archive/native/SDK identities. Original installation and
Wayland/closed-Steam state were restored. Selected Gameplay configuration and
controller-to-key delivery remain separate open gates: manifest acceptance,
Menu origins and a Gameplay set handle do not establish its selected groups.
Do not reset player layouts or enable native gameplay to bypass that gap.
See `DECK-CANDIDATE-NATIVE-IDENTITY-001` and `DECK-VIRTUAL-PAD-LEGACY-001`.

Fix the confirmed Linux/Deck F13-F24 conversion gap without changing the global
keymap or public input payload. The standard evdev map names these physical
keys FK13-FK24, but its symbols are media actions or NoSymbol; symbol-only
conversion emitted virtual key zero. The repair caches the active server's XKB
key names and rescues only unresolved media/missing symbols on those exact
physical keys. Recognized remaps, printable text, keypad modifiers and dedicated
media keys retain their existing behavior. Core and XKB mapping/name/device
notifications refresh the cache; no server query or allocation was added per key.
Held-key virtual identities remain pinned through repeats and release, so a
mapping change cannot strand the previous key; focus changes clear that state.

The isolated Xvfb/XTest regression failed before the repair with F13 press and
release both reporting zero. It now verifies all twelve down/up pairs through
the real X11/GLX host, alongside punctuation, auto-repeat and pointer edges.
All 62 Linux native tests pass under isolated Xvfb; synthetic XKB name/device
notifications also replace a stale cache from the actual server. A private
consumer on actual Deck Game Mode now received all twelve trusted down/up pairs
from a kernel-uinput keyboard while the original media/NoSymbol keymap remained
unchanged. F19 also worked during gameplay and after ordinary overlay B-close
with native/browser focus restored. Original installed files, symlinks and modes
were restored exactly; the temporary keyboard/pad service, socket and debugger
tunnel were removed. This is focused key conversion proof, not full gameplay,
built-in HID, actual live layout-switch or release-candidate qualification.
Windows `npm test`, platform/type/API checks, native format/check and native
tests pass (101 native passed, 13 existing hardware ignores). Linux package smoke
also passes in an isolated source fixture. A separately identified private Linux
addon was built; it requires at most GLIBC 2.39, not a generic Linux release
baseline. The virtual generic pad still produced no legacy D-pad key during
gameplay despite both controllers reporting the Gameplay set; direct keyboard
F19 on the same candidate worked. Do not treat conversion alone as fixing that
separate unqualified controller/configuration path or alter user bindings.

CI `36956812710` passed unit/native tests, isolated Linux Xvfb, package smoke,
dependency audit and all four Node compatibility jobs, but every platform stopped
at formatting: Rust stable advanced to 1.99 on October 1 and now formats wrapper
macro arguments with trailing commas. Formatting alone reproduced 31 compile
errors against the two older matchers. They now accept optional trailing commas,
with no generated API/argument change; Rust 1.99 formatting is applied. Corrected
Windows native check, full npm/native tests, format and API coverage pass;
the corrected Linux fixture passes all 62 native tests under Xvfb and package
smoke. Follow-up CI `36958046242` at `36a5bfe` passed all nine jobs, including
all three native targets, isolated Linux Xvfb, package smoke, dependency security
and Node 18/20/22/24 compatibility. Next: continue the separate virtual-controller
configuration diagnosis and consumer incoming-code review. The exact Deck-tested native
source remains `f8e01cb`; later formatting/matcher work is not a transferred
candidate-bound live receipt.
No release tag, published package, Steam configuration or global keymap changed.

### Completed incoming-main review

Review of incoming main `b6ccfe3` found and corrected four Deck-helper issues:
the inhibitor stop expanded malformed PID-file contents into `kill` arguments;
capture/close-glyph failures could continue to pointer input and return success;
an identical installed helper without executable permission was treated as
current; and remaining quiet-grep self-test pipelines could fail on producer
SIGPIPE under `pipefail`. Both inhibitor cleanup routes now validate one bounded
positive PID and quote it. Web-close requires its result file and valid display
geometry, propagates capture/detection/input errors and refuses an uncleared KWin
overview. The installer repairs executable permission atomically. Piped source
assertions consume their complete input without changing their conditions.

Failing-before tests reproduced malformed-PID signaling, a successful result
after failed capture/detection, and the non-executable helper installation. The
expanded helper, host-runner and overlay-matrix self-tests pass with stub input
and a local transport. The full Windows checks passed 484 JavaScript tests
(three existing skips), 101 native tests (13 existing hardware ignores), type
checking, platform/API coverage, native format/check and whitespace. No live
Deck session or Steam client was changed in this review.

Dependency auditing also found vulnerable transitive build tools. For that
remediation, only the lockfile records for `brace-expansion` (1.1.21, 2.1.7 and
5.0.12) and `fast-uri`
(3.1.8) changed; their dependency shapes and root dependency versions are intact.
The updated lockfile audits with zero vulnerabilities. A fresh Linux source
fixture with the changed helper/runner/lockfile passed `package:smoke`; the
Windows dependency install, build and typecheck also pass after the updates.
Main CI `36695993346` passed the three platform jobs and dependency audit, but
its package job stopped at `check:electron:latest`: upstream stable had moved
to 44.5.1. The QA example and lockfile now pin 44.5.1; the Windows ASAR fixture
derives its version from that example. A clean Windows install, the latest-pin
gate, full Windows checks and a fresh Linux `package:smoke` fixture all pass.
These are automated repository checks, not new live qualification on 44.5.1.
The follow-up [main CI run](https://github.com/jstroh/steam-bridge/actions/runs/36697016603)
at `c379a76` passed all nine jobs: Windows x64, Apple Silicon macOS, Linux x64
with isolated Xvfb, package smoke, four Node runtime versions and dependency
security auditing. The incoming-main review is complete.
This work changes repository QA tools and development dependencies; the frozen
published 0.4.10 tag and artifacts remain authoritative for that release.

The maintainer accepted the Windows caption-tooltip hover limitation as
non-blocking and requested release of the unchanged frozen `v0.4.10` candidate.
Do not continue tooltip experiments as a release prerequisite or include the
rejected filter. A fresh protected actual-game run on the exact candidate and
Electron 44.4.5 completed the seventeen manual checks and the four schema-7
cases, ending at the original 1280x720 size and position. Native System Menu
Size and keyboard input proved resize/minimum-size behavior; controller-bounded
pointer-border attempts are not claimed as successful. The ordinary Friends
overlay was observed over the game and closed with Escape. Complete unfiltered
logs pass the frozen receipt validator: 380 game samples at 59.9 median paint/fresh/
native FPS and 52 overlay samples at 59.0 median native FPS on a 60 Hz display.
Two JavaScript readiness promises returned false, with no final fallback/bypass;
the separate renderer wait-timeout count remained zero. All runtime/package
hashes and protections passed after clean exit. Owned QA state was restored.

The passing receipt hash is
`4443e024ea220ef013f64aa22197cc087f03887b002f014907b68aa94d7a3e4d`.
Only its sanitized compressed form was configured for the protected publisher.
[Publish run 36381702276](https://github.com/jstroh/steam-bridge/actions/runs/36381702276)
was dispatched once from the immutable tag using Release run 36292417069. The
maintainer approved the protected environment, and the publisher succeeded at
08:13:19 UTC. npm's initial processing delay resolved: an independent registry
download matches all frozen tarball bytes and all 89 package files, including
all three native targets. Registry signature and provenance verification passed,
binding the immutable tag, source and exact publisher invocation; `latest` is
0.4.10. The [stable GitHub Release](https://github.com/jstroh/steam-bridge/releases/tag/v0.4.10)
was published at 08:27:05 UTC after all six assets were independently downloaded
and matched by size/hash. The downloaded PDB matches the published addon and the
downloaded schema-7 receipt validates. The release-scoped proof secret was then
removed; the sanitized proof remains durably attached. Do not dispatch or publish
again. The tag and bytes remain
unchanged. The consumer's separate production build/signing/display gates are
not satisfied by this Bridge receipt.

Historical diagnosis: a controlled 30-second getter-null experiment suppressed
106 native host diagnostic reads, but the trace still recorded 18 long
PeekMessage stalls and fresh delivery stayed near 56 FPS; the getter is not a
necessary cause. Its original descriptor was restored and all QA launch state
cleaned up. Target, display, focus and viewport stayed unchanged.

A narrowly scoped `WM_NCMOUSEHOVER`/`HTMINBUTTON` prototype was rejected by
live evidence and removed from production source. The isolated build passed
102 native tests (13 hardware tests ignored), 485 JavaScript tests (3 skipped),
native check/format, platform/API and symbol checks. Protected actual gameplay
still reproduced recurring long pump gaps on pointer-only Minimize hover;
the diagnostic ring contained no matching hover event and had not filled.
Returning the pointer to the client restored healthy cadence. This public
message is not the observed tooltip callback interception point. Retain the
experimental binary, diff and raw evidence locally, not as release proof.
No global UI/security setting or frame/GPU policy was changed. A safe scoped
remedy remains open; do not ship ineffective interception or consume unrelated
nonclient messages. Preserve frozen candidate bytes below.

The qualified immutable `v0.4.10` candidate is at
`ef0a536fd28fe77ecfdb7571625742b9f609952c`, containing the merged whole-codebase
review (#17), Windows presentation repairs (#18), and narrow review fixes.
The original reports and later local QA have been reconciled. Preserve
the minimize/background recovery, adapter-switch fixes, optional dedicated
copy device, and measured one-frame queue improvement. The tag and candidate
artifacts are durably retained in the verified npm and stable GitHub releases.

### Current review corrections

- Linux keypad virtual keys now use Xlib's modifier-aware lookup for keypad
  navigation/digit keys. Num Lock plus Shift must agree with the text path;
  ordinary physical key mapping, repeat handling and punctuation stay intact.
  The new four-modifier-state press/release regression and all 11 Linux
  native-surface tests passed under isolated Xvfb.
- Windows output-adapter diagnostics now cache discovery per renderer,
  monitor and display-topology generation. Refresh on display/settings events,
  a stale DXGI factory, monitor changes, or renderer/swap-chain replacement.
  Cache missing results and the containing-output fallback too. Monitor-owner
  discovery remains first, including on hybrid GPUs whose swap chain cannot
  report its containing output. This changes diagnostics, not device selection,
  copy ownership, the two-copy bound, Present flags or frame-wait recovery.
- An initial proposal to restore maximum frame latency two was withdrawn
  before commit. The older cadence comparison is not evidence that depth one
  is defective with the newly repaired gating. Later hybrid-laptop QA at
  `2d2baa0` measured cursor latency back at the pre-latch baseline and healthy
  fresh delivery at 60 and 165 Hz. Keep depth one and its regression test;
  qualify cadence and responsiveness together on the immutable candidate.
- Local QA at `7987d63` found an active-overlay/minimized main-thread spin;
  the `bacc50b` retest reports CPU p50 0.2% instead of about one core, healthy
  restore, and no latch. Those newer results supersede the earlier failure;
  they are source-linked local evidence, not a new release receipt.
- Microsoft cleared the submitted local QA addon from `7987d63`, not every
  later build. Its reference SHA-256 is
  `9c6ba67b1c98e6cef5289f3d3b304eff7e1d64027458f6df319f9367ade0f874`.
  A new candidate must be independently hashed and qualified; do not reuse
  the already-published `0.4.9` tag or transfer clearance to different bytes.

The retained QA summaries have been reconciled with raw results and build
hashes; independent review, local checks, main CI and exact-tag CI passed.
Later hybrid tests reused the cleared executable, which currently identifies
Electron 44.4.3; their launch route supports that runtime inference but lacks
per-run executable attestation. Those tests do not qualify Electron 44.4.5.

### Immutable candidate inventory

- Source/main CI: `36292187153`; tag CI: `36292417095`; tag-push Release:
  `36292417069`. All succeeded for the exact candidate source above.
- The canonical package gate, all three native targets, and matching Windows
  symbols were downloaded without rebuilding. The package/bundle/addon hashes
  were independently checked and the publish-artifact verifier passed in
  verification-only mode.
- npm tarball SHA-256:
  `f4d4b7efe898eef14828c191b0ff4dce031ac1320ef1fac455a4fe82371a733f`.
- Windows addon SHA-256:
  `f6c5a686d2ec0694020b9fd0402ac8303eb5bf3c042e467f470ec76faf8fd081`.
- Windows bundle SHA-256:
  `9650a5a4e0ce1d4e0aa09314b53a59f59d7853c5ccd9f0723bac8a1c40dd3279`.
- Verified addon/PDB debug ID: `6cc0954d-3219-43a8-a8ff-220313a8bd3a-1`.

The retained earlier Microsoft-reviewed addon was independently found to match
`9c6ba67b...ade0f874`; it is not the new candidate. On 2026-09-27, the new
candidate's full `f6c5a686...af8fd081` hash, size, source and build were verified
in Microsoft's submission history alongside its clean Smart App Control
analyst reply. Generic pending/in-progress portal labels are not blockers.
Protected actual-game proof on the frozen candidate with Electron 44.4.5 now
passed as recorded above. Do not rebuild, retag, transfer prior clearance or
reuse a prior receipt. Post-publication identity and provenance verification passed.

The 2026-09-27 continuation extracted and fingerprint-verified the canonical
bundle and installed the frozen tarball in isolated staging. The retained
Electron44.4.5 consumer QA executable subsequently received its own clean
Smart App Control analyst reply; its exact submission binding, full file hash
and size were verified independently. The earlier missing executable is no
longer the target. The operator then confirmed other-host Steam/helper isolation
and availability for elevation/authentication. A reviewed isolated consumer
assembler completed, independently verifying every runtime and packaged file
and all 89 Bridge files against the frozen tarball. The already-staged consumer
was protected using the documented owner-right Apply/Audit route, with no
elevation or security-policy changes; an Interactive/Limited launch succeeded.
A scratch ASAR native-placement defect was corrected in a fresh QA directory,
preserving the rejected attempt. Exact native loading and standalone D3D11
startup then succeeded, but Steam explicitly logged the account off with
`Logged In Elsewhere` during qualification. After authorized remote-client/helper
isolation, an unchanged-candidate smoke reached actual gameplay and ordinary
Friends-overlay open/Escape-close, then exited zero with Steam surviving.
Gameplay paint/fresh/native medians were 59.9 FPS at 60 Hz; overlay native
median was 54.9 FPS, below the required 57. After the operator disconnected
remote streaming, a fresh unchanged-byte run without CDP measured 59.9 FPS
game paint/fresh, 59.8 native and 58.9 active-overlay native medians. DPI and
desktop-window coverage also changed, so streaming-only causation is unproven.
The exact Limited process and loaded modules were attested. Basic native
window transitions and the 640x480 minimum recovered; complete display/manual
coverage and final normal-size restoration were unproved by that earlier run.
Raw stderr matches
the Bridge Valve-startup classifier, but the consumer's literal-empty-stderr
contract conflicts with its mandatory CDP evidence and needs explicit resolution.
Five JavaScript readiness promises returned false (which may mean timeout,
unavailability or a stale generation), while the separate legacy renderer
timeout counter stayed zero; that does not establish zero asynchronous DXGI
timeouts. Neither fallback nor bypass remained active.

The local September 28 post-minimize deficit has been causally narrowed: the pointer was
left over the minimize button. A fresh pointer-only A/control/B/A/B/A run on
unchanged protected bytes, without minimizing or any other window transition,
held 59.9 FPS in the client and over plain caption, fell to about 53 native /
55 fresh FPS over the minimize button, and recovered to 59.9 on each return to
the client. A visible Minimize tooltip accompanied the failing hover. All
64 settled final-recovery samples had zero new gaps over 100 ms. Preserve the
earlier failed measurements, but supersede the minimize-required causal claim;
no version-to-version regression has been established.
This approximately 53-native/55-fresh hover result does not explain or replace
the original reporter's approximately 19.5-fresh/60-native hybrid-copy/bypass
problem; preserve the existing minimize/background and adapter repairs.

A separate short Chromium trace places recurring 124-129 ms stalls inside
main-thread PeekMessage with pending sent messages; non-client mouse messages
follow each stall. V8 profiles show no corresponding JavaScript/GC hotspot.
The renderer RAF remains healthy while main-process frame delivery pauses and
then bursts. A follow-up raw-protobuf native trace captured 601 main-thread
stack samples and 17 long PeekMessage spans. All 42 overlapping samples pass
through USER32 `__xxxTooltipCallback -> CreateTooltipWindow -> AnimateWindow
-> AnimateBlend`, ending in a layered-window update or explicit SleepEx wait.
Microsoft public PDB identity was matched using its documented implementation's
GUID/Info-age/DBI-age rule, and PE x64 runtime-function boundaries independently
confirm the tooltip and animation addresses belong to those functions. This
local stall is Windows caption-tooltip fade work on the frame-delivery thread;
the Steam hook is a caller, not demonstrated to own the delay. Why the tooltip
is repeatedly recreated and the appropriate scoped remedy remain open. No
shader, frame-queue, copy-device or restore-policy change follows from this
finding. The raw records and a bounded
second-hover slice are retained alongside an explicit capture-interruption
caveat for the extended observation. See the
[reconciled diagnostic evidence](test-findings-ledger.md#hybrid-gpu-recovery-and-queue-depth-evidence-reconciliation-2026-09-26).

These diagnostic runs exited zero with Steam surviving. Temporary shortcut/task
state was removed and final protection/content audits passed. Publication was
held during diagnosis; the later accepted limitation and successful exact-candidate
receipt are recorded above. Respect the presentation/lifecycle scope boundary
and do not treat the earlier diagnostic instrumentation or preparation as a
passing live receipt. No released runtime change, candidate rebuild or retag
followed from the tooltip experiment.

## Standing decisions

- Linux and Steam Deck Electron packages start with `--no-zygote` and
  `--no-sandbox`; never make them optional. See the
  [sandbox decision](native-overlay-presenter-plan.md#non-negotiable-linuxsteam-sandbox-decision).
- Windows uses the standalone D3D11 game host. Do not return to popup or child
  attached presenters. See the
  [Windows architecture](native-overlay-presenter-plan.md#read-first-after-compaction-windows-architecture).
- Linux and Steam Deck use one visible X11/GLX application-host window and a
  hidden offscreen Electron renderer. See the
  [settled host](native-overlay-presenter-plan.md#settled-linuxdeck-application-host).
- macOS support is Apple Silicon only; never package, launch or verify through
  Rosetta.

### 2026-09-24 whole-codebase review corrections

Fixed with failing-before tests or exact source traces:

- **Linux X11 keyboard.** Printable keysyms were passed through as Windows
  virtual keys (`.` arrived as Delete, `[` as Super). Punctuation now maps to
  the OEM keys, keypad/lock/Pause/Print/Super/Menu keys are mapped, and Num Lock
  selects the keypad level. XKB detectable auto-repeat is enabled and repeated
  presses carry the Windows repeat bit (an Xvfb/XTest hold produced 17
  release/press pairs before). Text comes from `XLookupString` plus
  `libxkbcommon`, so Caps Lock and non-ASCII keysyms work. Live proof is open:
  `LINUX-NATIVE-KEYBOARD-VK-001`.
- **Linux X11 pointer.** Mouse `wparam` now carries the Windows post-event
  button mask. Client geometry is cached per pump batch; 200 queued motion
  events fell from about 11-13 ms to 1.2-2.3 ms under Xvfb (diagnostic, not
  live Deck proof).
- **Windows text.** Non-BMP characters arrive as two UTF-16 surrogate
  `WM_CHAR` messages; the Electron forwarder sent each half alone and Electron
  44.4.5 inserted U+FFFD for each. Surrogates are now paired. Proven live on
  Windows for `SendInput` surrogate pairs and the emoji panel:
  `WINDOWS-NATIVE-CHAR-SURROGATE-001`.
- **Callback dispatch.** User callbacks no longer run under the registry
  mutex; registering or dropping a callback from inside one deadlocked before.
  Unregistering waits for an in-flight hook, and a disconnected JavaScript
  handle ignores events Steam had already queued for the JavaScript thread.
- **`init` app IDs.** Numeric, environment and object forms share one
  validator (positive integer, at most `0xffffffff`).
- **macOS launcher.** The launcher compiled into consumer apps no longer runs
  arbitrary `--steam-bridge-launch-target` paths or applies arbitrary env-file
  variables. The live `core` matrix passed 37/37 at `44b035aa` with App ID
  `480`, every case through Steam and the hardened launcher:
  `MAC-LAUNCHER-ARGUMENT-CONFINEMENT-001` is settled. See the
  [macOS verification](macos-verification-2026-09-24.md).
- **macOS harness.** The matrix environment gate loads the `./steamworks`
  entry, and `npm pack --json` readers accept npm 12's name-keyed output.
- **CI.** Jobs default to `contents: read`; workflow scripts read refs from
  `$env:` rather than interpolating them. Linux reruns native tests under Xvfb
  with `STEAM_BRIDGE_REQUIRE_X11_TESTS=1`. The Windows present-stall unit test
  no longer depends on event-loop timing (reproduced with a 15 ms stall after
  the pump).
- **Smaller fixes.** CPU overlay frames reuse their buffer on Linux and
  Windows; `init` rewrites the Steam app-ID environment only when it differs;
  `build.rs` gates its Windows-only helper; the legacy-layout CLI is committed
  executable.
- **Electron 44.4.5.** Upstream stable moved from 44.4.4, which failed
  `check:electron:latest`; the example, Windows ASAR fixture and lockfile pin
  44.4.5. Earlier 44.4.4 live evidence does not carry over.
- **Privacy.** Committed notes, tests and examples use generic
  `consumer`/`CONSUMER-*` placeholders instead of private product, repository,
  tracker, account-path or app identifiers.

### 2026-09-24 Windows Electron 44.4.5 local requalification

A local, not candidate-bound, Windows pass on Electron 44.4.5 at `727bf77` was
green. See `WIN-ELECTRON-4445-LOCAL-001` for what it covers:

- **Build.** The build was exact: `npm pack` from a scratch copy with the
  addon under its prebuild name, installed as a normal directory into the
  configured consumer. That consumer was overridden locally from its pinned
  Electron 44.4.3 and packaged unsigned for QA.
- **Presentation and overlay.** One standalone D3D11 host rendered at 60 FPS,
  with presenter, native-host and renderer diagnostics agreeing on
  `windows-d3d11`. The QA-menu Friends overlay opened, sent its callbacks and
  closed with Escape, and a duplicate open was suppressed.
- **Window and focus.** Maximize, minimize and restore, keyboard sizing to
  the logical minimum, fullscreen, and focus away and back all passed.
- **Text.** Emoji and non-BMP CJK arrived as one character each.
- **Shutdown.** The app exited cleanly with code 0, and Steam kept running.

Mouse edge, corner and title drags also pass, including the clamp to the
logical minimum, and the host followed a live 125%-to-250% display change.

On 2026-09-25 the published-`0.4.9` QA build was also launched through the
Steam client from a non-Steam shortcut. It passed game entry, backend agreement
in every report, the QA-menu and Shift+Tab overlay open with Escape close, F11
and restore, focus away and back, and an Alt+F4 exit with code 0. Two
behaviours were observed; details are in the ledger row:

- Each Friends activation also raised Steam's desktop client windows. This is
  probably a shortcut-harness artifact.
- The intentional 5-second `windowsSharedTextureResumeDelayMs` hold freezes
  the game image after every overlay close.

Not covered: an immutable release candidate, a display matrix, and receipts. For automation:
an elevated foreground utility makes UIPI silently drop injected input, so
check the foreground owner and the host's message counters before trusting
a `SendInput` result. The public example passes a direct App ID `480` smoke,
but its `presenter-*` actions intentionally fail on Windows, so it cannot
prove Windows overlay routes.

### 2026-09-25 independent Windows review of this branch

- **Fixed:**
  - `29f49d5`: unregistering a Steam-thread hook returned while a dispatch
    was still running, a regression from moving callbacks out of the
    registry lock. A test fails before the fix.
  - `82071f3`: doc corrections: checkpoint-move wording, remaining consumer
    remnants, and `close()` failure behaviour.
- **Rejected:** the missing-XTest CI risk (the Xvfb step ran the end-to-end
  test), surrogate-pairing gaps (traced), and launcher and `npm pack` parser
  memory-safety or shape issues.
- **Residual, not fixed:**
  - A consumer `onBeforeDispatch` hook sees raw surrogate halves.
  - Nested unregistration from inside another dispatch does not wait.
  - The macOS launcher derives its directory from `argv[0]`.
  - The env-file filter is a denylist.
  - Non-init app IDs lack an upper bound.
- **Checks on Windows:** everything passed except `package:smoke`:
  - Passed: `check:platform`, `native:build`, `npm test` (476/473 pass, 82
    native), `native:fmt`, `native:check`, `api:check`, `git diff --check`.
  - `package:smoke` stops on environment only: CRLF checkout line endings and
    an elevated shell. The same write-protection self-test passes with a
    non-admin token.

Verified without code changes: the `NativeBinding` interface matches all 1,153
napi-generated functions by name, arity, parameter type and optionality; all
210 native callback IDs match the SDK; KWin `qdbus` calls are each bounded by
their timeouts; networking batch-receive errors need corrupted Steam structs
and every message is still released.

### 2026-09-25 Steam Deck remote helper

Goal: lasting SSH access to the Deck in Game and Desktop Mode through the
runner, on branch `claude/steam-deck-remote-helper` from `35164c3`.

- **Helper.** `scripts/steam-deck-remote.sh` now holds every Deck session step
  the runner used to send as inline shell: environment and display selection,
  capture, input, focus and state probes, close verification, the shortcut
  wrapper, keep-awake, launch and cleanup. The runner installs it when its
  content changes (`cmp`, then an atomic `mv`) and calls it. A fake-SSH
  comparison against `35164c3` found no change in the seven Python blocks, the
  wrapper, the env-file bytes (including URLs with `?`, `&` and spaces), the
  remote step order, or the runner output.
- **Preflight** also reports the SteamOS release, session mode, Desktop panel
  power, the six runner tools and `/dev/uinput` access. `check_ssh` used to
  succeed even when SSH failed, because it read `$?` after an `if`; it now
  returns the SSH status.
- **Access between runs:** `npm run steam-deck:remote -- <command>`,
  `--mode capture`, `session game|desktop` (`steamos-session-select gamescope`
  or `plasma-wayland`; plain `plasma` starts Plasma X11), and `wake-display`.
- **Live, in the 13:19-13:39 UTC game-lock window:** the helper switched
  Desktop -> Game -> Desktop through `steamos-session-select`, about 8 s each
  way, with a Gamescope capture in Game Mode (`DECK-SESSION-SELECT-001`).
  The matrix `shortcut-friends` case (App ID `480`, the package already on the
  Deck) then passed with both the new runner and the old one, with matching
  artifacts (`DECK-HOST-001`). Steam was shut down again afterwards. Earlier
  live checks were preflight, status, capture and cleanup. Other ledger rows
  from today: `DECK-DESKTOP-DPMS-CAPTURE-001`, `DECK-STEAM-GAME-LOCK-001`,
  `DECK-STEAM-COLD-LAUNCH-001`.
- **Game lock:** the Deck shares one Steam account with other machines. Run
  nothing that starts Steam on the Deck without the account's game lock.
- **Fixed after the comparison:** the web-close probe set `RESULT_FILE`
  without exporting it, so its close wait never read the lifecycle log and
  always waited the full 3 seconds. It was kept unchanged for the byte-for-byte
  runner comparison and is now passed to the wait, which returns as soon as
  the lifecycle log records the close. The wait now takes the result file as
  an argument, and the helper self-test covers both outcomes.
- **Self-test fixes, 2026-09-29:** the inhibitor-cleanup check treated a
  killed but unreaped (zombie) `sleep` as still running, so it failed where
  init does not reap orphans; it now ignores zombies. The runner's wrapper
  checks piped `sed` into `grep -q` under `pipefail`, which could fail on
  SIGPIPE; they now grep captured text. The wrapper env file, which can carry
  the smoke control token, is now written owner-only (`0600`).

## Open consumer and platform follow-ups

1. The Bridge candidate-bound Windows four-case proof on Electron 44.4.5 passed
   as recorded above. A consuming game's changed production package still needs
   its own protected launch, display matrix and required receipts. Earlier local
   emoji/non-BMP input evidence and the new Bridge receipt do not replace those
   separate consumer gates.
   `WIN-OVERLAY-RESUME-HOLD-001` covers the 5-second frozen frame after every
   overlay close. A one-rig A/B (5000, 250 and 0 ms) found no correctness
   failure without the hold. It did find a few slow copies and two single
   Present stalls under 200 ms at resume. A follow-up decision A/B on the
   same rig passed 500 ms, with no stall, slow copy or artifact. 250 ms had
   one 137 ms Present stall, and the 5000 ms hold often froze on a fading
   overlay frame. The consumer now overrides the delay to 500 ms. The
   default stays at 5000 ms until the A/B passes on more GPUs and displays
   and a post-close state signal is found.
   The consumer now pins Electron 44.4.5, which needs a new Windows runtime
   epoch before release.
   `WIN-COPY-COMPLETION-FOCUS-001` has a second affected report on `0.4.9`
   (hybrid NVIDIA laptop: copies about 100 ms and fresh delivery about 19 FPS
   once foreground). A single-GPU desktop did not reproduce it but showed a
   20-36 ms completion floor at 3440x1440@50. Next: a hybrid-GPU run, GPU
   timestamps around the copy, and an A/B that moves the copy off the host's
   render/Present context.
   Cause found on 2026-09-25: one 25 ms frame-wait timeout (minimize,
   occlusion, F11, overlay or a zone load) permanently latches
   `frameLatencyWaitBypassed`; ungated presents then queue ahead of the copy
   on the same context, and cross-adapter present lengthens that queue. See
   `WIN-FRAME-WAIT-BYPASS-LATCH-001`. Done: expected iconic or hidden
   timeouts no longer latch. The occlusion guard never runs, because a
   flip-model swap chain does not return `DXGI_STATUS_OCCLUDED`, so full
   occlusion by another window still latches and recovers through the
   render re-arm. A latch needs three consecutive
   unexpected timeouts, and both native and JavaScript recover without timers
   on restore, occlusion end, a swap-chain resize, or four consecutive
   signalled polls while bypassed. An adapter switch now releases the old swap
   chain before attaching the new one (`WIN-ADAPTER-SWITCH-SWAPCHAIN-001`).
   Diagnostics now report adapter LUIDs, cross-adapter present, latch and
   re-arm counts, and sampled GPU copy time. The opt-in
   `windowsDedicatedCopyDevice` option moves the copy off the host queue:
   latched completion falls from about 48 ms to 1.35 ms in the harness and
   from 20-37 ms to about 1.3 ms live on a single-GPU desktop. It stays off by
   default until an NVIDIA hybrid laptop at 60 Hz passes the candidate gate in
   `WIN-FRAME-WAIT-BYPASS-LATCH-001`.
2. A live Linux Desktop and Steam Deck keyboard case, as described in the
   ledger entry.
3. Maintainer decision: Git history still contains private product names and
   a Steam account number that looked real (see below). Rewriting it needs
   explicit approval.
4. Release procedure: the documentation-only publish route restores the
   predecessor's proven native payload only for the hard-coded `v0.1.6` tag in
   `release.yml`. For any other tag the Release run rebuilds the addons, so the
   route passes only if that rebuild is byte-identical to the previous release.
   Nothing here proves builds are reproducible; confirm it or generalize the
   restore step before relying on the route.
5. Known low-severity items, not fixed: `startSteam()` and
   `configureSteamElectron()` keep owned cleanup entries for resources the
   caller closed until the application closes; the Electron forwarder keys
   held keys by key code, so left and right Shift share one entry.

The smoke self-tests' Steam `userdata` account number also appeared as
`[U:1:…]` in a copied connection log with real timestamps, so it was treated
as a real account ID and replaced with synthetic `12345678`, and the shortcut
app ID with synthetic `3000000001`. The values are arbitrary inside each self-test.

Documentation cleanup (2026-09-25): old checkpoints moved, with private identifiers redacted, to
[checkpoint history](checkpoint-history.md), and standing decisions moved to the
presenter plan. The README, user guides, CONTRIBUTING, RELEASING, PRIVACY,
signing policy and Steam Input example were checked against the code and
corrected. Relative links and anchors across all tracked Markdown are clean.

## Last verification

- 2026-12-27, local 0.4.21 on Apple Silicon. Node 22.13.0 and npm 11.21.3
  passed the platform checks (105 passed, 3 skipped), 625 JS tests, 56 native
  tests, API and format checks, and package smoke with 95 packaging tests.
  The packed JS runtime passed Node 18, 20, 22 and 24. The native development
  library loaded with both companions on Mac. A hidden Electron 45.8.2
  renderer exercised both preloads, input delivery, simulated focus changes
  and reload with synthetic devices. No live Steam client was involved.
  Windows and Linux Rust test sources type-checked without host build scripts.
  The two rectangle tests also ran separately with overflow checks enabled.
  Native execution on those targets and hardware qualification are pending.

- 2026-10-27 dependency refresh (unreleased source on main): development tools
  advance to `@electron/asar` 4.3.1, `@napi-rs/cli` 3.10.9, `@sentry/cli`
  3.8.2 and `electron-builder` 26.18.1 (its `v26` tag; `latest` still names
  26.18.0), all still exact pins. The QA example, derived Windows ASAR fixture
  and lock pin latest stable Electron 45.1.0; 44.7.0 carried
  GHSA-jr5w-w6x2-84p9. Electron 45 ships a Windows Error Reporting helper,
  `electron_wer.dll`, that registers for `__fastfail` crashes only when named
  `<exe>_wer.dll`. electron-builder 26.18.1 renames it, and because
  `@electron/packager` 20.3.0 does not, the example packager now renames it to
  `SteamBridgeSmoke_wer.dll`. Both packaged layouts were inspected, but no
  packaged app was launched, so helper registration and fail-fast dump capture
  are unproved. In-range lock updates move undici to 6.29.1/7.30.1 and fast-uri
  to 3.1.9, so the moderate lock audit is clean without new overrides, and both
  vendored build-only derivatives still resolve. `@napi-rs/lzma`, reached only
  through `napi --use-napi-cross`, stays at 1.4.5: 1.5.x requires Node ^22.20,
  so `npm ci` on the 22.13 floor would warn EBADENGINE and skip its native
  binding. No lock entry now rejects Node 22.13.0. `cargo update` takes
  compatible crates, including napi 3.15.0, napi-derive 3.6.13 and tokio
  1.54.1 (clearing RUSTSEC-2026-0386). The
  unreferenced macOS `cocoa` dependency moves to 0.27. Workflows pin
  setup-node v7.1.0, upload-artifact v7.0.2, download-artifact v8.0.2 and the
  current rust-toolchain stable commit by full SHA. Skipped: TypeScript 7.0.2,
  whose main export lacks the compiler API that the native-binding manifest
  audit uses, and zbus 6, which defers builder errors to `build()` and splits
  service/runtime features, so it needs Linux session-bus proof. zbus 5 keeps
  three RustSec unmaintained warnings. Electron 45 no longer downloads its
  binary at install; `electron .` fetches it on first launch. Windows: npm ci,
  full `npm test` (558 JavaScript tests, 555 passing with 3 platform skips;
  112 native tests passing with 13 hardware tests ignored), platform, API and
  latest-Electron checks, zero-finding npm and RustSec audits, native
  fmt/check, a Release-style `napi build` and `example:package:win` with its
  packaged native-binding probe all pass. Windows package smoke stops only at
  `WIN-PACKAGE-SMOKE-HOST-001`. A clean WSL Ubuntu copy of the final tree
  passes npm ci, the complete package smoke and 558/558 unit tests; before the
  electron-builder and lzma corrections it also passed the Linux all-target
  check and 77 X11-required native tests. macOS compile/tests, Electron 45
  gameplay and every device or release qualification still need CI or live
  proof.
- 2026-10-06 source preparation: package/root/lock versions agree at0.4.11;
  the example, derived Windows ASAR fixture and exact Electron lock record
  agree at44.6.0, verified against the public registry. This metadata check
  does not prove a locally installed smoke executable. Seven of nine formatter
  regressions fail before the repair, including the real asynchronous Roarr
  child exiting on RangeError. The three-line licensed derivative preserves
  the builder/Get3/proxy/logger versions. All62 focused formatter, unchanged
  upstream and cache/downloader cases pass afterward; the lock audit reports
  zero vulnerabilities, and latest-Electron/platform/whitespace checks pass.
  Initial source a19196a passes eight of nine CI jobs, including both other
  native targets, package smoke and security. Windows CI and Release preflight
  fail only the two formatter/upstream raw-hash checks; reproducing CRLF bytes
  yields both observed hashes. Explicit vendor LF attributes repair checkout
  identity. Current source23053a9 passes all nine CI jobs in
  [37579928376](https://github.com/jstroh/steam-bridge/actions/runs/37579928376).
  Nonpublishing preflight
  [37579929001](https://github.com/jstroh/steam-bridge/actions/runs/37579929001)
  passes all three prebuilds and the exact Windows package gate. The downloaded
  Windows addon/PDB debug ID matches; this remains preflight proof, not an
  immutable tag candidate, Microsoft determination or protected live receipt.
- 2026-10-04 follow-up build-cache guard review: sixteen added failing-before
  cases expose forbidden extension/error fallback, request/Vary mismatches and
  stale shared s-maxage reuse in the preceding local patch. The explicitly
  versioned `.2` derivative applies a common restriction to evaluateRequest and
  both stale-extension helpers, and validates request matching/no-cache before
  error fallback. All fifty repository cases pass, including the actual cached
  downloader's 503 rejection, permitted public fallback and conditional 304
  reuse. The unchanged exact upstream128-test suite passes. Only the local
  policy version lock record changes; stable builder/get versions remain intact.
  Full Windows545 JavaScript tests (542 passes/three skips),101 native passes/
  13 ignores and all normal gates pass. Fresh locked Linux installation passes
  all50 policy cases and complete package smoke with an unchanged lock, using
  the retained native payload for loading only. Eight actual canonical
  downloader/TLS checks pass. Consumer build-only integration also passes its
  focused installed-source/downloader checks and fresh Linux lock install;
  its separate lint-tool braces advisory remains unpatched. Follow-up source
  `1cfb401` is pushed and the remote hash verified. CI
  [37228339125](https://github.com/jstroh/steam-bridge/actions/runs/37228339125)
  passes all nine exact-source jobs: the three native platforms, package smoke,
  npm/Rust security and packed Node18/20/22/24 compatibility. The watcher exits
  zero and an independent result confirms every job. No live CI wait remains.
  Earlier nine-job CI below qualifies the preceding `.1` source only.
  This is build-tool source proof, not a new device, native or release receipt.
- 2026-10-04 compatible build-cache repair: the root development dependency now
  selects the explicitly versioned local `4.3.0-steam-bridge.1` derivative, with
  BSD license/provenance retained. A synchronous revalidation guard rejects the
  known `max-stale` and response-no-cache bypasses without changing stable
  builder/downloader APIs. Seven of eighteen policy cases failed before; all
  eighteen and serialized controls pass after. The exact upstream128-test suite
  and eight actual downloader/TLS loopback controls pass. The repository's24-case
  gate follows the real builder dependency chain and checks the installed bytes,
  proxy, timeout, retry, mirror, checksum and artifact-cache behavior.
  Full Windows npm/native, platform/API, native formatting/check and whitespace
  pass:519 JavaScript tests (516 passes/three skips),101 native passes/13 ignores.
  Only the root, old policy and new local policy lock records change. Windows
  lock-only audit and a fresh locked Linux install report zero vulnerabilities;
  Linux policy tests and complete package smoke pass, with its lock unchanged.
  The retained Linux addon is used for loading only, not a new native/device
  qualification. Source `8f81b19` is pushed and its remote hash verified. CI
  [37225511429](https://github.com/jstroh/steam-bridge/actions/runs/37225511429)
  passed all nine jobs, including all native targets, package smoke, npm/Rust
  security audit, the Node22.13 development floor and packed Node18/20/22/24
  runtime compatibility. No published runtime payload, downloader-major override, audit exception,
  system security policy or release qualification changes. See the
  [repair receipt](build-cache-policy-remedy-review-2026-10-04.json) and
  [provenance/retirement conditions](../../vendor/http-cache-semantics/BRIDGE_PATCH.md).
- 2026-10-04 upstream-cache recheck: npm published http-cache-semantics 4.3.0,
  but its integrity-verified source does not change the reported max-stale
  reuse branch. Isolated actual-module comparisons against installed 4.2.0
  reproduce the same shared-cookie, proxy-revalidate and response-no-cache
  counterexamples in both versions, including serialized policy round trips.
  The three ordinary/revalidation controls also agree. The advisory currently
  lists affected versions only through 4.2.0, but that range is not evidence
  that 4.3.0 remedies the observed behavior. No repository dependency update,
  downloader override, audit suppression or publication was performed. An
  actual-module loopback comparison now rejects a raw downloader-major-5 override:
  it ignores the builder's request timeout and explicit HTTP proxy agent, and its
  HTTP503 error no longer matches the builder's retry predicate. The checksum
  and artifact-cache controls pass in both versions. The stable v26 registry tag
  still requires downloader major 3; the major-5 toolchain is an uninstalled alpha.
  This is compatibility evidence, not a completed security repair or live exploit.
  See the [downloader comparison](build-downloader-compatibility-review-2026-10-04.json).
  The unchanged upstream and raw-major rejection remains valid; the later local
  compatible repair is recorded above. See the sanitized [source review receipt](cache-policy-security-review-2026-10-04.json)
  and `CROSS-BUILD-UNPATCHED-CACHE-AUDIT-001` in the ledger.
  Full Windows npm/native tests, platform/API, native formatting/check and
  whitespace checks pass. An isolated Linux Git-archive fixture with these
  documentation changes passes complete package smoke after a fresh locked
  npm ci; its lockfile hash is unchanged. The retained Linux addon is used
  only for package loading, not new native or candidate-bound live proof.
- 2026-10-03 source CI at `0b07a8e` completed: Windows, Linux (including
  isolated Xvfb), Apple Silicon macOS, package smoke and all four Node runtime
  jobs pass. The dependency audit fails on GHSA-ch52-4w7c-c8xp, propagated into
  eight high-severity development/build-tool findings. Production-only audit
  is clean. As of that check, latest http-cache-semantics was affected 4.2.0
  with no patched version; the separate 4.3.0 source recheck above retains the
  blocker. Do not force
  a builder downgrade or override its downloader across a breaking major API.
  No audit bypass, package publication or release qualification followed.
  See `CROSS-BUILD-UNPATCHED-CACHE-AUDIT-001` in the findings ledger.
- 2026-10-03 reviewed input source at `e1d2495`: full Windows npm test passes
  492 JavaScript tests (three existing skips) and 101 native tests (13 hardware
  ignores), plus platform, native format/check, API and whitespace gates. Eight
  actual service/preload tests preserve both strict renderer polling and advanced
  manual compatibility. A fresh Git-archive Linux fixture passes build and complete
  package smoke using a retained Linux native payload only for package loading;
  this is not new native or candidate-bound live proof. The native Windows package
  smoke hits the already-recorded POSIX-permission environment limitation; no host
  security or permission policy was changed. Source push does not publish, repin,
  transfer old live qualification or satisfy the remaining consumer/device gates.
- 2026-09-30 incoming-main review: the four helper corrections above have
  failing-before coverage. With the QA example on Electron 44.5.1, full
  Windows tests, typecheck, platform/API checks, native format/check, the
  latest-pin gate, zero-vulnerability dependency audit and fresh Linux
  `package:smoke` pass. No live Deck session or release artifacts were changed.
- 2026-09-29, main `aceeb4c` merged with the Deck helper branch plus the fixes
  above, on Linux: helper, runner and matrix self-tests, `npm test`
  (487/487 JavaScript plus native tests), `package:smoke`, `check:platform`,
  `native:fmt`, `api:check`, and `git diff --check`. No product code changed.
- Release 0.4.10: exact-tag CI/build and protected schema-7 four-case proof
  passed; npm signature/attestation and 89-file identity checks passed; all six
  GitHub assets matched independent downloads and the Windows symbols pair.
  The final documentation/recovery update passed `package:smoke`, whitespace
  checks and an independent privacy/accuracy review. The Windows tooltip hover
  limitation remains explicitly accepted, not fixed.

- A focused installed-`0.4.9` high-refresh diagnostic on Windows 11 / AMD hybrid
  hardware held 165.0 fresh FPS and 164.53 native/DXGI FPS for an uncontaminated
  30-second interval at 165 Hz. A subsequent external desktop-mode/DPI change
  moved the display to 60 Hz and latched the old JavaScript wait fallback.
  A later PresentMon trace measured 59.915 displayed FPS but about 79.87 ms
  median Present-to-display delay. This is old-runtime diagnostic evidence,
  not a candidate pass or physical input-latency measurement. After the remote
  session ended, a clean restart and uninterrupted minute at 165 Hz held
  164.973 fresh / 164.174 native-DXGI FPS, with two admission drops, 36 repeated
  refreshes, no fallback and no Present budget overruns. The second trace
  elevation request was canceled, so this minute uses built-in/DXGI evidence,
  not a 165 Hz OS trace. The game/debug listener exited and the original desktop
  mode was restored; see `WIN-HIGH-REFRESH-PRESENT-001` in the ledger.

- Main `9ec1faa`: all CI jobs passed; local `npm test` passed 484 JavaScript
  tests (3 skipped) and 98 native tests (13 hardware tests ignored). Platform,
  native formatting/check, API coverage and dependency audit passed.
- Current narrow correction: Windows native tests passed 101/101 (13 hardware
  tests ignored); Linux native-surface tests passed 11/11 under Xvfb. Full
  Windows npm test passed (484 JavaScript tests, 3 skipped), as did formatting,
  native check, API coverage, platform check, dependency audit and diff check.
  Exact corrected-tree and tag CI/package smoke also passed. Two focused
  actual-device tests passed separately: output ownership without a swap chain,
  and copy timing/adapter diagnostics. They do not replace candidate-bound
  actual-game live proof; that separate proof subsequently passed as recorded above.
- Steam Deck remote helper branch on macOS: runner, helper and matrix
  self-tests, `npm test` (477/477 JavaScript plus native tests),
  `package:smoke`, and `git diff --check`. Live on the Deck (SteamOS 3.8.11)
  at `c0e047b`: both session switches and the `shortcut-friends` case with the
  new and the old runner.
- CI green on every job at `a27b9cc`. Locally: `npm test` 476/476, native tests
  including the X11 tests under Xvfb, `npm run api:check`,
  `npm run check:platform`, and `git diff --check`.
- macOS Apple Silicon: `core` overlay matrix 37/37 at `44b035aa`.
- Windows 11 x64 at `727bf77`: `npm test` 476 tests (473 pass, 3 skipped),
  81 native tests passing with 3 hardware-only tests ignored, the local
  Electron 44.4.5 live pass above, and the example's direct App ID `480`
  smoke. On 2026-09-25 at `6b43256`: `npm test` again 476 tests (473 pass, 3
  skipped) and 82 native tests, plus the Steam-client shortcut launch.
- WSL2 Ubuntu 26.04.1 LTS on the same laptop at `6b43256`, with Node 22.23.3
  and Rust 1.98.1, from a Linux-filesystem clone with LF line endings. These
  are routine checks only; WSL gives no live Steam overlay proof.
  - Passed: `npm ci`, `check:platform`, `native:build`, `native:fmt`,
    `native:check`, `api:check`, `package:smoke`, `git diff --check`, and the
    native tests under Xvfb with `STEAM_BRIDGE_REQUIRE_X11_TESTS=1`.
  - `npm test` passes 476/476 JavaScript and 57/57 Rust tests with `DISPLAY`
    unset, as in CI. Under WSLg's own XWayland display,
    `x11_probe_window_reports_keyboard_and_pointer_edges` runs without the
    Xvfb requirement and fails its XTest button-click assertion. The keyboard
    assertions before it pass, and the same test passes under Xvfb, so run
    Linux native tests under Xvfb on WSLg.
