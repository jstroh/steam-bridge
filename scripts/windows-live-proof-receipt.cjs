#!/usr/bin/env node

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  createCandidateArchive,
  createCandidateBinding,
  fingerprintCandidateDirectory,
  hashCanonicalJson,
  validateCandidateBinding,
  verifyCandidateDirectory
} = require("./windows-release-candidate-fingerprint.cjs");
const {
  inspectCandidatePackage,
  verifyInstalledPackage,
  validateConsumerPackageBinding
} = require("./windows-consumer-package-binding.cjs");

const RECEIPT_KIND = "steam-bridge-windows-live-proof-receipt";
const RECEIPT_SCHEMA_VERSION = 8;
const RECEIPT_HASH_DOMAIN = "steam-bridge-windows-standalone-live-proof-receipt-v8";
const EVIDENCE_HASH_DOMAIN = "steam-bridge-windows-standalone-live-proof-evidence-v1";
const EVIDENCE_KIND = "steam-bridge-windows-standalone-consumer-evidence";
const EVIDENCE_SCHEMA_VERSION = 1;
const RECEIPT_PREFIX = "STEAM_BRIDGE_WINDOWS_LIVE_PROOF_RECEIPT ";
const EXPECTED_BACKEND = "windows-d3d11";
const EXPECTED_HOST_STYLE = "standalone";
const MAX_JSON_BYTES = 1024 * 1024;
const MAX_FRAME_LATENCY_WAIT_TIMEOUT_COUNT = 3;
const MAX_PACING_SAMPLE_INTERVAL_MS = 2000;
const MAX_TARGET_UNSYNCHRONIZED_SAMPLE_COUNT = 3;
const TARGET_DISPLAY_TOLERANCE_HZ = 1;
const EXPECTED_SHARED_TEXTURE_COMPLETION_MODE = "d3d11-fence-async";
const MAX_ASYNC_SHARED_TEXTURE_COPY_IN_FLIGHT = 2;
const MIN_ASYNC_SHARED_TEXTURE_SATURATION_DROP_ALLOWANCE = 16;
const MAX_ASYNC_SHARED_TEXTURE_SATURATION_DROP_RATIO = 0.005;
const MIN_ASYNC_SHARED_TEXTURE_SLOW_ALLOWANCE = 8;
const MAX_ASYNC_SHARED_TEXTURE_SLOW_RATIO = 0.001;
const LEGACY_STDERR_POLICY = "empty-or-valve-minidump-startup-v1";
const STDERR_POLICY = "empty-or-valve-startup-with-known-safe-storage-deprecations-v2";
const SAFE_STORAGE_DEPRECATION_LINES = Object.freeze([
  "(electron) 'safeStorage.isEncryptionAvailable' is deprecated and will be removed. Please use 'safeStorage.isAsyncEncryptionAvailable' instead.",
  "(electron) 'safeStorage.decryptString' is deprecated and will be removed. Please use 'safeStorage.decryptStringAsync' instead.",
  "(electron) 'safeStorage.encryptString' is deprecated and will be removed. Please use 'safeStorage.encryptStringAsync' instead."
]);
const VALVE_STDERR_BASE_BYTES = Buffer.byteLength(
  "Setting breakpad minidump AppID = \nSteamInternal_SetMinidumpSteamID:  Caching Steam ID:   [API loaded no]"
);
const WINDOWS_RUNTIME_FILES = Object.freeze([
  "steam_bridge_native.win32-x64-msvc.node",
  "steam_api64.dll",
  "sdkencryptedappticket64.dll"
]);
const MANUAL_CHECK_KEYS = Object.freeze([
  "cleanShutdown",
  "cursorBehavior",
  "focusReturn",
  "fullscreenRestore",
  "maximizeRestore",
  "menuInteraction",
  "minimizeRestore",
  "minimumSize",
  "noFlicker",
  "noPurpleSurface",
  "noTinySurface",
  "overlayClientAlignment",
  "overlayClose",
  "resize",
  "roundedCorners",
  "startupChrome",
  "titleDrag"
]);
const PROFILE_CONTRACTS = Object.freeze([
  Object.freeze({
    name: "standalone-consumer",
    suite: "standalone-consumer",
    activeCaseCount: 1,
    cases: Object.freeze([
      Object.freeze({ id: "standalone-startup" }),
      Object.freeze({ id: "standalone-window-transitions" }),
      Object.freeze({ id: "standalone-steam-overlay" }),
      Object.freeze({ id: "standalone-frame-pacing" })
    ])
  })
]);
const TOTAL_CASE_COUNT = PROFILE_CONTRACTS[0].cases.length;
const TOTAL_ACTIVE_CASE_COUNT = PROFILE_CONTRACTS[0].activeCaseCount;

if (require.main === module) {
  if (process.argv.includes("--self-test")) {
    selfTest();
    console.log("Windows standalone live-proof receipt self-test passed.");
  } else if (process.argv.includes("--write-evidence-template")) {
    try {
      writeEvidenceTemplate(parseEvidenceTemplateArgs(process.argv.slice(2)));
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    }
  } else {
    try {
      main();
    } catch (error) {
      console.error(error);
      console.error("Windows standalone live-proof receipt generation failed closed.");
      process.exitCode = 1;
    }
  }
}

function parseEvidenceTemplateArgs(args) {
  const filtered = args.filter((arg) => arg !== "--write-evidence-template");
  const names = new Map([
    ["--audit-manifest", "auditManifest"],
    ["--stdout", "stdout"],
    ["--stderr", "stderr"],
    ["--output", "output"]
  ]);
  const options = {};
  for (let index = 0; index < filtered.length; index += 2) {
    const name = filtered[index];
    const key = names.get(name);
    assert.ok(key, "Unknown evidence-template argument.");
    assert.equal(options[key], undefined, "Duplicate evidence-template argument.");
    const value = filtered[index + 1];
    assert.ok(value && !value.startsWith("--"), "Evidence-template argument is missing a value.");
    options[key] = value;
  }
  assert.equal(Object.keys(options).length, names.size, "Evidence-template arguments are incomplete.");
  return options;
}

function writeEvidenceTemplate(options) {
  const audit = readStableJson(path.resolve(options.auditManifest), "package audit manifest").value;
  const candidateBinding = createCandidateBinding(audit);
  const output = path.resolve(options.output);
  const outputRoot = path.dirname(output);
  const stdout = path.resolve(options.stdout);
  const stderr = path.resolve(options.stderr);
  assertPathInside(outputRoot, stdout, "stdout");
  assertPathInside(outputRoot, stderr, "stderr");
  readStableRealFile(outputRoot, stdout, "standalone stdout");
  readStableRealFile(outputRoot, stderr, "standalone stderr");
  writePrivateJson(output, {
    kind: EVIDENCE_KIND,
    schemaVersion: EVIDENCE_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    candidateBindingSha256: candidateBinding.bindingSha256,
    logs: {
      stdout: path.relative(outputRoot, stdout),
      stderr: path.relative(outputRoot, stderr)
    },
    manualChecks: Object.fromEntries(MANUAL_CHECK_KEYS.map((key) => [key, false])),
    qa: {
      actualGame: false,
      actualSteamClient: false,
      developmentToolsOpen: false,
      ordinaryOverlayOnly: false,
      purchaseOrSubscriptionAuthorized: false,
      steamClientStable: false
    }
  });
  console.log("Wrote fail-closed standalone evidence template: " + output);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const receipt = generateLiveProofReceipt(options);
  writePrivateJson(path.resolve(options.output), receipt);
  console.log(RECEIPT_PREFIX + receipt.receiptSha256);
}

function parseArgs(args) {
  const names = new Map([
    ["--audit-manifest", "auditManifest"],
    ["--tarball", "tarball"],
    ["--candidate-directory", "candidateDirectory"],
    ["--consumer-package-directory", "consumerPackageDirectory"],
    ["--evidence", "evidence"],
    ["--output", "output"]
  ]);
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const name = args[index];
    const key = names.get(name);
    assert.ok(key, "Unknown live-proof receipt argument.");
    assert.equal(options[key], undefined, "Duplicate live-proof receipt argument.");
    const value = args[index + 1];
    assert.ok(value && !value.startsWith("--"), "Live-proof receipt argument is missing a value.");
    options[key] = value;
  }
  assert.equal(Object.keys(options).length, names.size, "Live-proof receipt arguments are incomplete.");
  return options;
}

function generateLiveProofReceipt(options) {
  const auditArtifact = readStableJson(path.resolve(options.auditManifest), "package audit manifest");
  const audit = auditArtifact.value;
  const candidateBinding = createCandidateBinding(audit);
  const candidateDirectory = path.resolve(options.candidateDirectory);
  const consumerPackageDirectory = path.resolve(options.consumerPackageDirectory);
  const evidencePath = path.resolve(options.evidence);
  const outputPath = path.resolve(options.output);
  assertOutputOutsideInputs(outputPath, [
    candidateDirectory,
    consumerPackageDirectory,
    path.dirname(evidencePath)
  ]);
  const candidatePackage = inspectCandidatePackage(path.resolve(options.tarball), candidateBinding.package.tarballSha256);
  if (audit.package.tarball.size !== undefined) assert.equal(candidatePackage.binding.tarball.size, audit.package.tarball.size);
  const installedRuntime = verifyConsumerPackage(consumerPackageDirectory, audit, candidatePackage);
  const evidenceArtifact = readStableRealJson(
    path.dirname(evidencePath),
    evidencePath,
    "standalone consumer evidence"
  );
  const evidence = validateStandaloneEvidence(
    evidenceArtifact.value,
    candidateBinding,
    path.dirname(evidencePath)
  );
  const finalCandidateBinding = verifyCandidateDirectory(candidateDirectory, audit);
  assert.deepEqual(finalCandidateBinding, candidateBinding, "Candidate directory changed after live proof.");
  const finalAuditArtifact = readStableJson(path.resolve(options.auditManifest), "package audit manifest");
  const finalEvidenceArtifact = readStableRealJson(
    path.dirname(evidencePath),
    evidencePath,
    "standalone consumer evidence"
  );
  const finalCandidatePackage = inspectCandidatePackage(path.resolve(options.tarball), candidateBinding.package.tarballSha256);
  assert.deepEqual(finalCandidatePackage.binding, candidatePackage.binding, "Canonical TGZ changed during receipt generation.");
  const finalInstalledRuntime = verifyConsumerPackage(consumerPackageDirectory, audit, finalCandidatePackage);
  assert.ok(auditArtifact.bytes.equals(finalAuditArtifact.bytes), "Package audit changed during receipt generation.");
  assert.ok(evidenceArtifact.bytes.equals(finalEvidenceArtifact.bytes), "Evidence changed during receipt generation.");
  assert.deepEqual(finalInstalledRuntime, installedRuntime, "Consumer package changed during receipt generation.");
  const profile = buildProfileReceipt(
    candidateBinding,
    installedRuntime,
    evidence,
    sha256(evidenceArtifact.bytes)
  );
  return assembleLiveProofReceipt(candidateBinding, [profile], new Date().toISOString(), true);
}

function verifyConsumerPackage(packageDirectory, audit, candidatePackage) {
  const stat = fs.lstatSync(packageDirectory);
  assert.equal(stat.isSymbolicLink(), false, "Consumer package must be a real registry/tarball install, not a link.");
  assert.ok(stat.isDirectory(), "Consumer package path must be a directory.");
  assert.equal(
    normalizePath(fs.realpathSync.native(packageDirectory)),
    normalizePath(packageDirectory),
    "Consumer package path must not traverse a junction or reparse point."
  );
  const packageBinding = verifyInstalledPackage(packageDirectory, candidatePackage);
  assert.equal(packageBinding.packageName, audit.package.name, "Consumer package name differs from the candidate.");
  assert.equal(packageBinding.packageVersion, audit.package.version, "Consumer package version differs from the candidate.");
  const expectedFiles = audit.finalBundle && audit.finalBundle.files;
  assert.ok(expectedFiles && typeof expectedFiles === "object", "Audit is missing final Windows runtime files.");
  const files = {};
  for (const name of WINDOWS_RUNTIME_FILES) {
    const file = candidatePackage.files.find(file => file.relativePath === name);
    assert.ok(file && file.size > 0, "Canonical TGZ is missing a Windows runtime file.");
    assert.equal(
      file.sha256,
      expectedFiles[name] && expectedFiles[name].sha256,
      "Consumer runtime " + name + " differs from the audited candidate."
    );
    if (expectedFiles[name].size !== undefined) assert.equal(file.size, expectedFiles[name].size, "Canonical runtime size differs from the audited candidate.");
    files[name] = { bytes: file.size, sha256: file.sha256 };
  }
  return { packageName: packageBinding.packageName, packageVersion: packageBinding.packageVersion, files, packageBinding };
}

function validateStandaloneEvidence(evidence, candidateBinding, evidenceRoot) {
  assertExactKeys(
    evidence,
    ["candidateBindingSha256", "generatedAt", "kind", "logs", "manualChecks", "qa", "schemaVersion"],
    "standalone consumer evidence"
  );
  assert.equal(evidence.kind, EVIDENCE_KIND);
  assert.equal(evidence.schemaVersion, EVIDENCE_SCHEMA_VERSION);
  assertIsoTimestamp(evidence.generatedAt, "standalone evidence timestamp");
  assert.equal(evidence.candidateBindingSha256, candidateBinding.bindingSha256);
  assertExactKeys(evidence.logs, ["stderr", "stdout"], "standalone evidence logs");
  assertExactKeys(evidence.manualChecks, MANUAL_CHECK_KEYS, "standalone manual checks");
  for (const key of MANUAL_CHECK_KEYS) {
    assert.equal(evidence.manualChecks[key], true, "Manual standalone check did not pass: " + key);
  }
  assertExactKeys(
    evidence.qa,
    [
      "actualGame",
      "actualSteamClient",
      "developmentToolsOpen",
      "ordinaryOverlayOnly",
      "purchaseOrSubscriptionAuthorized",
      "steamClientStable"
    ],
    "standalone QA declaration"
  );
  assert.equal(evidence.qa.actualGame, true);
  assert.equal(evidence.qa.actualSteamClient, true);
  assert.equal(evidence.qa.developmentToolsOpen, false);
  assert.equal(evidence.qa.ordinaryOverlayOnly, true);
  assert.equal(evidence.qa.purchaseOrSubscriptionAuthorized, false);
  assert.equal(evidence.qa.steamClientStable, true);
  const stdoutArtifact = readEvidenceFile(evidenceRoot, evidence.logs.stdout, "standalone stdout");
  const stderrArtifact = readEvidenceFile(evidenceRoot, evidence.logs.stderr, "standalone stderr");
  const stderr = inspectStderr(stderrArtifact.bytes);
  const runtime = inspectRuntimeLog(stdoutArtifact.bytes.toString("utf8"));
  return {
    generatedAt: evidence.generatedAt,
    manualChecks: { ...evidence.manualChecks },
    qa: { ...evidence.qa },
    runtime,
    artifacts: {
      stdout: { bytes: stdoutArtifact.bytes.length, sha256: sha256(stdoutArtifact.bytes) },
      stderr
    }
  };
}

function inspectStderr(bytes) {
  const summary = { bytes: bytes.length, sha256: sha256(bytes) };
  if (bytes.length === 0) {
    return { ...summary, classification: "empty", startupMessageCount: 0, safeStorageWarningCount: 0 };
  }
  const text = bytes.toString("utf8");
  assert.ok(Buffer.from(text).equals(bytes), "Standalone stderr contains invalid UTF-8.");
  const lines = text.split(/\r?\n/u);
  if (lines[lines.length - 1] === "") lines.pop();
  const warnings = new Set();
  let startupMessageCount = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (SAFE_STORAGE_DEPRECATION_LINES.includes(line)) {
      assert.ok(!warnings.has(line), "Standalone stderr contains a duplicate deprecation warning.");
      warnings.add(line);
      continue;
    }
    const match = /^Setting breakpad minidump AppID = ([1-9][0-9]{0,9})$/u.exec(line);
    assert.ok(
      match && Number(match[1]) <= 0xffffffff && startupMessageCount === 0 &&
        /^SteamInternal_SetMinidumpSteamID:  Caching Steam ID:  [1-9][0-9]{16} \[API loaded no\]$/u.test(lines[index + 1] || ""),
      "Standalone stderr contains unexpected output."
    );
    startupMessageCount = 2;
    index += 1;
  }
  return {
    ...summary,
    classification: warnings.size > 0 ? "windows-startup-with-known-deprecations" : "valve-minidump-startup",
    startupMessageCount,
    safeStorageWarningCount: warnings.size
  };
}

function knownDeprecationStderrByteSizes(startupMessageCount, warningCount) {
  const sizes = new Set();
  for (let mask = 1; mask < 2 ** SAFE_STORAGE_DEPRECATION_LINES.length; mask += 1) {
    const selected = SAFE_STORAGE_DEPRECATION_LINES.filter((line, index) => (mask & (1 << index)) !== 0);
    if (selected.length !== warningCount) continue;
    const warningBytes = selected.reduce((total, line) => total + Buffer.byteLength(line), 0);
    const lineCount = startupMessageCount + warningCount;
    const minimumAppDigits = startupMessageCount === 2 ? 1 : 0;
    const maximumAppDigits = startupMessageCount === 2 ? 10 : 0;
    for (let appDigits = minimumAppDigits; appDigits <= maximumAppDigits; appDigits += 1) {
      const contentBytes = warningBytes + (startupMessageCount === 2 ? VALVE_STDERR_BASE_BYTES - 1 + appDigits + 17 : 0);
      for (let newlineBytes = lineCount - 1; newlineBytes <= lineCount * 2; newlineBytes += 1) {
        sizes.add(contentBytes + newlineBytes);
      }
    }
  }
  return sizes;
}

function inspectRuntimeLog(stdout) {
  const samples = [];
  for (const line of stdout.split(/\r?\n/)) {
    const match = line.match(/\[steam-native-host-fps\]\s+(\{.*\})\s*$/);
    if (match) samples.push(JSON.parse(match[1]));
  }
  assert.ok(samples.length >= 3, "Standalone proof requires at least three FPS samples.");
  let firstSharedTextureCopyCompletedCount;
  let previousSharedTextureCopyCompletedCount = 0;
  for (const sample of samples) {
    assert.equal(sample.nativePresenter && sample.nativePresenter.deviceLost, false);
    assert.equal(sample.nativePresenter && sample.nativePresenter.deviceLostCount, 0);
    assert.equal(sample.nativePresenter && sample.nativePresenter.deviceRecoveryCount, 0);
    const waitTimeoutCount = sample.nativePresenter && sample.nativePresenter.frameLatencyWaitTimeoutCount;
    assert.ok(
      Number.isSafeInteger(waitTimeoutCount) &&
        waitTimeoutCount >= 0 &&
        waitTimeoutCount <= MAX_FRAME_LATENCY_WAIT_TIMEOUT_COUNT,
      "Standalone frame-latency wait timeout count exceeded the bounded menu-transition allowance."
    );
    const presenter = sample.nativePresenter;
    const copy = presenter && presenter.sharedTextureCopy;
    assert.equal(copy && copy.completionMode, EXPECTED_SHARED_TEXTURE_COMPLETION_MODE);
    for (const key of [
      "completedCount",
      "submissionFailureCount",
      "timeoutCount",
      "fatalTimeoutCount",
      "inFlight",
      "maxInFlight",
      "saturationDropCount",
      "rendererInFlight",
      "rendererMaxInFlight",
      "rendererSaturationDropCount"
    ]) {
      assert.ok(
        Number.isSafeInteger(copy && copy[key]) && copy[key] >= 0,
        "Standalone asynchronous shared-texture copy telemetry is missing or invalid: " + key
      );
    }
    assert.equal(copy.submissionFailureCount, 0);
    assert.equal(copy.timeoutCount, 0);
    assert.equal(copy.fatalTimeoutCount, 0);
    assert.equal(copy.rendererSaturationDropCount, 0);
    assert.ok(copy.inFlight <= copy.maxInFlight);
    assert.ok(copy.rendererInFlight <= copy.rendererMaxInFlight);
    assert.ok(copy.maxInFlight <= MAX_ASYNC_SHARED_TEXTURE_COPY_IN_FLIGHT, "Standalone process exceeded the two-copy limit.");
    assert.ok(copy.rendererMaxInFlight <= MAX_ASYNC_SHARED_TEXTURE_COPY_IN_FLIGHT, "Standalone renderer exceeded the two-copy limit.");
    assert.ok(
      copy.completedCount >= previousSharedTextureCopyCompletedCount,
      "Standalone asynchronous shared-texture completed count regressed."
    );
    if (firstSharedTextureCopyCompletedCount === undefined) {
      firstSharedTextureCopyCompletedCount = copy.completedCount;
    }
    previousSharedTextureCopyCompletedCount = copy.completedCount;
    const saturationDropAllowance = Math.max(
      MIN_ASYNC_SHARED_TEXTURE_SATURATION_DROP_ALLOWANCE,
      Math.ceil(copy.completedCount * MAX_ASYNC_SHARED_TEXTURE_SATURATION_DROP_RATIO)
    );
    assert.ok(
      copy.saturationDropCount <= saturationDropAllowance,
      "Standalone asynchronous shared-texture saturation drops exceeded the bounded backpressure allowance."
    );
    const slowCount = presenter.sharedTextureCopySlowCount;
    assert.ok(Number.isSafeInteger(slowCount) && slowCount >= 0);
    assert.ok(slowCount <= copy.completedCount);
    const slowAllowance = Math.max(
      MIN_ASYNC_SHARED_TEXTURE_SLOW_ALLOWANCE,
      Math.ceil(copy.completedCount * MAX_ASYNC_SHARED_TEXTURE_SLOW_RATIO)
    );
    assert.ok(
      slowCount <= slowAllowance,
      "Standalone asynchronous shared-texture slow completions exceeded the bounded transition allowance."
    );
    assert.equal(sample.nativeHost && sample.nativeHost.backend, EXPECTED_BACKEND);
    assert.equal(sample.nativeHost && sample.nativeHost.rendererBackend, EXPECTED_BACKEND);
    assert.equal(sample.nativeHost && sample.nativeHost.hostStyle, EXPECTED_HOST_STYLE);
    assert.equal(sample.nativeHost && sample.nativeHost.parentHwnd, null);
  }
  const pacingCandidates = samples.filter(
    (sample) =>
      (sample.phase === "game" || sample.phase === "overlay") &&
      sample.nativeHost &&
      sample.nativeHost.minimized !== true &&
      Number.isFinite(sample.intervalMs) &&
      sample.intervalMs > 0 &&
      sample.intervalMs <= MAX_PACING_SAMPLE_INTERVAL_MS &&
      Number.isFinite(sample.gameSurface && sample.gameSurface.paintFps) &&
      sample.gameSurface.paintFps >= 0 &&
      Number.isFinite(sample.nativePresenter && sample.nativePresenter.presentFps) &&
      sample.nativePresenter.presentFps > 0
  );
  for (const sample of pacingCandidates) {
    assert.ok(Number.isFinite(sample.targetFps) && sample.targetFps > 0, "Standalone target FPS is missing.");
    assert.ok(
      Number.isFinite(sample.display && sample.display.hz) && sample.display.hz > 0,
      "Standalone display refresh is missing."
    );
  }
  const targetUnsynchronizedSampleCount = pacingCandidates.filter(
    (sample) => Math.abs(sample.targetFps - sample.display.hz) > TARGET_DISPLAY_TOLERANCE_HZ
  ).length;
  assert.ok(
    targetUnsynchronizedSampleCount <= MAX_TARGET_UNSYNCHRONIZED_SAMPLE_COUNT,
    "Standalone target/display transition sample count exceeded the bounded allowance."
  );
  const pacingSamples = pacingCandidates.filter(
    (sample) => Math.abs(sample.targetFps - sample.display.hz) <= TARGET_DISPLAY_TOLERANCE_HZ
  );
  const gameSamples = pacingSamples.filter(
    (sample) => sample.phase === "game" && sample.gameSurface.paintFps > 0
  );
  const overlaySamples = pacingSamples.filter((sample) => sample.phase === "overlay");
  assert.ok(gameSamples.length >= 3, "Standalone proof requires at least three active game FPS samples.");
  assert.ok(overlaySamples.length >= 3, "Standalone proof requires at least three active Steam-overlay FPS samples.");
  const gameMetrics = summarizePacingPhase(gameSamples, "Game", true);
  const overlayMetrics = summarizePacingPhase(overlaySamples, "Steam overlay", false);
  const finalSample = pacingSamples[pacingSamples.length - 1];
  const frameLatencyWaitTimeoutCount = Math.max(
    ...samples.map((sample) => sample.nativePresenter.frameLatencyWaitTimeoutCount)
  );
  const finalSharedTextureCopy = finalSample.nativePresenter.sharedTextureCopy;
  assert.ok(
    finalSharedTextureCopy.completedCount > firstSharedTextureCopyCompletedCount,
    "Standalone asynchronous shared-texture copies did not advance during proof."
  );
  const sharedTextureCopySlowCount = Math.max(
    ...samples.map((sample) => sample.nativePresenter.sharedTextureCopySlowCount)
  );
  const sharedTextureCopyMaxInFlight = Math.max(
    ...samples.map((sample) => sample.nativePresenter.sharedTextureCopy.maxInFlight)
  );
  const sharedTextureCopyRendererMaxInFlight = Math.max(
    ...samples.map((sample) => sample.nativePresenter.sharedTextureCopy.rendererMaxInFlight)
  );
  const targetFps = finalSample.targetFps;
  const displayHz = finalSample.display.hz;
  const host = finalSample.nativeHost;
  assert.deepEqual(host.logicalClientSize, { height: 720, width: 1280 });
  assert.deepEqual(host.minimumClientSize, { height: 480, width: 640 });
  assert.ok(Number.isFinite(host.windowDpi) && host.windowDpi > 0, "Standalone window DPI is missing.");
  assert.equal(finalSample.nativePresenter.frameLatencyWaitable, true);
  for (const required of [
    "[steam-native-host] first Electron shared texture",
    "[steam-native-host] fullscreen on",
    "[steam-native-host] fullscreen off",
    "[steam-native-host] renderer paused while minimized",
    "[steam-native-host] renderer resumed after minimize",
    "\"active\":true",
    "\"active\":false",
    "[steam-native-host-overlay-open] {\"dialog\":\"Friends\",\"source\":\"qa-menu\"}"
  ]) {
    assert.ok(stdout.includes(required), "Standalone runtime log is missing: " + required);
  }
  assert.match(stdout, /\[steam-native-host-renderer\]\s+viewport\s+\d+x\d+\s+->\s+(?!1280x720)\d+x\d+/);
  assert.doesNotMatch(
    stdout,
    /deviceLost":true|GPU device|ResizeBuffers failed|present failed|fatal(?!TimeoutCount)|panic|crashed|unhandled|Error presenting Electron frame|MicroTxnAuthorization|purchase[^\r\n]*authoriz|subscription[^\r\n]*authoriz/i
  );
  return {
    backend: EXPECTED_BACKEND,
    hostStyle: EXPECTED_HOST_STYLE,
    parentHwnd: null,
    logicalClientSize: host.logicalClientSize,
    minimumClientSize: host.minimumClientSize,
    windowDpi: host.windowDpi,
    displayHz: Math.round(displayHz),
    targetFps: Math.round(targetFps),
    gameSampleCount: gameSamples.length,
    gameMedianPaintFpsTenths: gameMetrics.medianPaintFpsTenths,
    gameMedianSharedTextureFpsTenths: gameMetrics.medianSharedTextureFpsTenths,
    gameMedianPresentFpsTenths: gameMetrics.medianPresentFpsTenths,
    overlaySampleCount: overlaySamples.length,
    overlayMedianPaintFpsTenths: overlayMetrics.medianPaintFpsTenths,
    overlayMedianPresentFpsTenths: overlayMetrics.medianPresentFpsTenths,
    frameLatencyWaitable: true,
    frameLatencyWaitTimeoutCount,
    deviceLostCount: 0,
    deviceRecoveryCount: 0,
    sharedTextureCompletionMode: EXPECTED_SHARED_TEXTURE_COMPLETION_MODE,
    sharedTextureCopyCompletedCount: finalSharedTextureCopy.completedCount,
    sharedTextureCopySubmissionFailureCount: 0,
    sharedTextureCopyTimeoutCount: 0,
    sharedTextureCopyFatalTimeoutCount: 0,
    sharedTextureCopySaturationDropCount: finalSharedTextureCopy.saturationDropCount,
    sharedTextureCopyRendererSaturationDropCount: 0,
    sharedTextureCopyMaxInFlight,
    sharedTextureCopyRendererMaxInFlight,
    sharedTextureCopySlowCount,
    targetUnsynchronizedSampleCount
  };
}

function summarizePacingPhase(samples, label, requirePaintAtTarget) {
  const targetFps = median(samples.map((sample) => sample.targetFps));
  const medianPaintFps = median(samples.map((sample) => sample.gameSurface.paintFps));
  const medianPresentFps = median(samples.map((sample) => sample.nativePresenter.presentFps));
  let medianSharedTextureFps;
  if (requirePaintAtTarget) {
    assert.ok(medianPaintFps >= targetFps * 0.95, label + " median game-surface FPS is below 95% of target.");
    for (const sample of samples) {
      assert.ok(Number.isFinite(sample.gameSurface.sharedTextureFps) && sample.gameSurface.sharedTextureFps >= 0,
        label + " fresh-texture FPS is missing or invalid.");
    }
    medianSharedTextureFps = median(samples.map((sample) => sample.gameSurface.sharedTextureFps));
    assert.ok(medianSharedTextureFps >= targetFps * 0.95, label + " median fresh-texture FPS is below 95% of target.");
  }
  assert.ok(medianPresentFps >= targetFps * 0.95, label + " median native-present FPS is below 95% of target.");
  return {
    medianPaintFpsTenths: Math.round(medianPaintFps * 10),
    ...(requirePaintAtTarget ? { medianSharedTextureFpsTenths: Math.round(medianSharedTextureFps * 10) } : {}),
    medianPresentFpsTenths: Math.round(medianPresentFps * 10)
  };
}

function median(values) {
  assert.ok(values.length > 0, "Cannot compute a median without samples.");
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function buildProfileReceipt(candidateBinding, installedRuntime, evidence, evidenceManifestSha256) {
  const contract = PROFILE_CONTRACTS[0];
  return {
    name: contract.name,
    suite: contract.suite,
    candidateBindingSha256: candidateBinding.bindingSha256,
    evidenceManifestSha256,
    evidenceSha256: hashCanonicalJson(EVIDENCE_HASH_DOMAIN, {
      candidateBindingSha256: candidateBinding.bindingSha256,
      installedRuntime,
      evidence
    }),
    caseIds: contract.cases.map((entry) => entry.id),
    caseCount: contract.cases.length,
    activeCaseCount: contract.activeCaseCount,
    cleanCaseCount: contract.cases.length,
    crashCount: 0,
    passed: true,
    installedRuntime,
    runtime: evidence.runtime,
    artifacts: evidence.artifacts,
    manualChecks: evidence.manualChecks,
    qa: evidence.qa
  };
}

function assembleLiveProofReceipt(candidateBinding, profiles, generatedAt, sameSteamIdentityAcrossProfiles) {
  validateCandidateBinding(candidateBinding);
  const base = {
    kind: RECEIPT_KIND,
    schemaVersion: RECEIPT_SCHEMA_VERSION,
    generatedAt,
    candidate: candidateBinding,
    proofContract: {
      target: "x86_64-pc-windows-msvc",
      architecture: "standalone-native-host-offscreen-electron",
      expectedNativeHostBackend: EXPECTED_BACKEND,
      expectedNativeHostStyle: EXPECTED_HOST_STYLE,
      attachedWindowsSupported: false,
      popupOrChildFallbackAllowed: false,
      candidateBoundConsumerInstall: true,
      actualGameRequired: true,
      actualSteamClientRequired: true,
      humanInputRequired: false,
      manualVisualQaRequired: true,
      ordinaryOverlayQaMenuRequired: true,
      purchaseAuthorizationAllowed: false,
      stderrPolicy: STDERR_POLICY,
      fpsPhases: ["game", "overlay"],
      minimumFpsSamplesPerPhase: 3,
      maximumPacingSampleIntervalMs: MAX_PACING_SAMPLE_INTERVAL_MS,
      maximumFrameLatencyWaitTimeoutCount: MAX_FRAME_LATENCY_WAIT_TIMEOUT_COUNT,
      maximumTargetUnsynchronizedSampleCount: MAX_TARGET_UNSYNCHRONIZED_SAMPLE_COUNT,
      targetDisplayToleranceHz: TARGET_DISPLAY_TOLERANCE_HZ,
      minimumGameMedianPaintAndPresentPercentOfDisplayTarget: 95,
      minimumGameMedianSharedTexturePercentOfDisplayTarget: 95,
      maximumSharedTextureCopiesInFlight: MAX_ASYNC_SHARED_TEXTURE_COPY_IN_FLIGHT,
      minimumOverlayMedianPresentPercentOfDisplayTarget: 95,
      profileCount: PROFILE_CONTRACTS.length,
      caseCount: TOTAL_CASE_COUNT,
      activeCaseCount: TOTAL_ACTIVE_CASE_COUNT
    },
    profiles,
    totals: {
      profileCount: PROFILE_CONTRACTS.length,
      caseCount: TOTAL_CASE_COUNT,
      activeCaseCount: TOTAL_ACTIVE_CASE_COUNT,
      cleanCaseCount: TOTAL_CASE_COUNT,
      crashCount: 0,
      sameCandidateAcrossProfiles: true,
      sameSteamIdentityAcrossProfiles
    }
  };
  return { ...base, receiptSha256: hashCanonicalJson(RECEIPT_HASH_DOMAIN, base) };
}

function readAndValidateLiveProofReceipt(filePath, expectedCandidateBinding) {
  return validateLiveProofReceipt(
    readStableJson(path.resolve(filePath), "live-proof receipt").value,
    expectedCandidateBinding
  );
}

function validateLiveProofReceipt(receipt, expectedCandidateBinding) {
  assertExactKeys(
    receipt,
    ["candidate", "generatedAt", "kind", "profiles", "proofContract", "receiptSha256", "schemaVersion", "totals"],
    "live-proof receipt"
  );
  assert.equal(receipt.kind, RECEIPT_KIND);
  assert.equal(receipt.schemaVersion, RECEIPT_SCHEMA_VERSION);
  assertIsoTimestamp(receipt.generatedAt, "live-proof receipt timestamp");
  validateCandidateBinding(receipt.candidate);
  if (expectedCandidateBinding) {
    validateCandidateBinding(expectedCandidateBinding);
    assert.deepEqual(receipt.candidate, expectedCandidateBinding);
  }
  const stderrPolicy = receipt.proofContract && receipt.proofContract.stderrPolicy;
  assert.ok([LEGACY_STDERR_POLICY, STDERR_POLICY].includes(stderrPolicy), "Unsupported live-proof stderr policy.");
  assert.deepEqual(receipt.proofContract, {
    target: "x86_64-pc-windows-msvc",
    architecture: "standalone-native-host-offscreen-electron",
    expectedNativeHostBackend: EXPECTED_BACKEND,
    expectedNativeHostStyle: EXPECTED_HOST_STYLE,
    attachedWindowsSupported: false,
    popupOrChildFallbackAllowed: false,
    candidateBoundConsumerInstall: true,
    actualGameRequired: true,
    actualSteamClientRequired: true,
    humanInputRequired: false,
    manualVisualQaRequired: true,
    ordinaryOverlayQaMenuRequired: true,
    purchaseAuthorizationAllowed: false,
    stderrPolicy,
    fpsPhases: ["game", "overlay"],
    minimumFpsSamplesPerPhase: 3,
    maximumPacingSampleIntervalMs: MAX_PACING_SAMPLE_INTERVAL_MS,
    maximumFrameLatencyWaitTimeoutCount: MAX_FRAME_LATENCY_WAIT_TIMEOUT_COUNT,
    maximumTargetUnsynchronizedSampleCount: MAX_TARGET_UNSYNCHRONIZED_SAMPLE_COUNT,
    targetDisplayToleranceHz: TARGET_DISPLAY_TOLERANCE_HZ,
    minimumGameMedianPaintAndPresentPercentOfDisplayTarget: 95,
    minimumGameMedianSharedTexturePercentOfDisplayTarget: 95,
    maximumSharedTextureCopiesInFlight: MAX_ASYNC_SHARED_TEXTURE_COPY_IN_FLIGHT,
    minimumOverlayMedianPresentPercentOfDisplayTarget: 95,
    profileCount: PROFILE_CONTRACTS.length,
    caseCount: TOTAL_CASE_COUNT,
    activeCaseCount: TOTAL_ACTIVE_CASE_COUNT
  });
  assert.ok(Array.isArray(receipt.profiles));
  assert.equal(receipt.profiles.length, PROFILE_CONTRACTS.length);
  validateProfileReceipt(receipt.profiles[0], PROFILE_CONTRACTS[0], receipt.candidate, stderrPolicy);
  assert.deepEqual(receipt.totals, {
    profileCount: PROFILE_CONTRACTS.length,
    caseCount: TOTAL_CASE_COUNT,
    activeCaseCount: TOTAL_ACTIVE_CASE_COUNT,
    cleanCaseCount: TOTAL_CASE_COUNT,
    crashCount: 0,
    sameCandidateAcrossProfiles: true,
    sameSteamIdentityAcrossProfiles: true
  });
  const { receiptSha256, ...base } = receipt;
  assert.match(receiptSha256 || "", /^[a-f0-9]{64}$/);
  assert.equal(receiptSha256, hashCanonicalJson(RECEIPT_HASH_DOMAIN, base));
  return receipt;
}

function validateProfileReceipt(profile, contract, candidateBinding, stderrPolicy) {
  assertExactKeys(
    profile,
    [
      "activeCaseCount",
      "artifacts",
      "candidateBindingSha256",
      "caseCount",
      "caseIds",
      "cleanCaseCount",
      "crashCount",
      "evidenceManifestSha256",
      "evidenceSha256",
      "installedRuntime",
      "manualChecks",
      "name",
      "passed",
      "qa",
      "runtime",
      "suite"
    ],
    "live-proof profile"
  );
  assert.equal(profile.name, contract.name);
  assert.equal(profile.suite, contract.suite);
  assert.equal(profile.candidateBindingSha256, candidateBinding.bindingSha256);
  assert.match(profile.evidenceManifestSha256 || "", /^[a-f0-9]{64}$/);
  assert.match(profile.evidenceSha256 || "", /^[a-f0-9]{64}$/);
  assert.deepEqual(profile.caseIds, contract.cases.map((entry) => entry.id));
  assert.equal(profile.caseCount, contract.cases.length);
  assert.equal(profile.activeCaseCount, contract.activeCaseCount);
  assert.equal(profile.cleanCaseCount, contract.cases.length);
  assert.equal(profile.crashCount, 0);
  assert.equal(profile.passed, true);
  assertExactKeys(
    profile.installedRuntime,
    ["files", "packageBinding", "packageName", "packageVersion"],
    "live-proof installed runtime"
  );
  assert.equal(profile.installedRuntime.packageName, "steam-bridge");
  assert.equal(profile.installedRuntime.packageVersion, candidateBinding.package.version);
  validateConsumerPackageBinding(profile.installedRuntime.packageBinding, candidateBinding);
  assertExactKeys(profile.installedRuntime.files, WINDOWS_RUNTIME_FILES, "live-proof runtime files");
  for (const name of WINDOWS_RUNTIME_FILES) {
    assertExactKeys(
      profile.installedRuntime.files[name],
      ["bytes", "sha256"],
      "live-proof runtime file " + name
    );
    assert.match(profile.installedRuntime.files[name].sha256, /^[a-f0-9]{64}$/);
    assert.ok(Number.isSafeInteger(profile.installedRuntime.files[name].bytes));
    assert.ok(profile.installedRuntime.files[name].bytes > 0);
  }
  assert.deepEqual(Object.keys(profile.manualChecks).sort(), [...MANUAL_CHECK_KEYS].sort());
  for (const key of MANUAL_CHECK_KEYS) assert.equal(profile.manualChecks[key], true);
  assertExactKeys(
    profile.qa,
    [
      "actualGame",
      "actualSteamClient",
      "developmentToolsOpen",
      "ordinaryOverlayOnly",
      "purchaseOrSubscriptionAuthorized",
      "steamClientStable"
    ],
    "live-proof QA declaration"
  );
  assert.equal(profile.qa.actualGame, true);
  assert.equal(profile.qa.actualSteamClient, true);
  assert.equal(profile.qa.developmentToolsOpen, false);
  assert.equal(profile.qa.ordinaryOverlayOnly, true);
  assert.equal(profile.qa.purchaseOrSubscriptionAuthorized, false);
  assert.equal(profile.qa.steamClientStable, true);
  assertExactKeys(
    profile.runtime,
    [
      "backend",
      "deviceLostCount",
      "deviceRecoveryCount",
      "displayHz",
      "frameLatencyWaitTimeoutCount",
      "frameLatencyWaitable",
      "gameMedianPaintFpsTenths",
      "gameMedianSharedTextureFpsTenths",
      "gameMedianPresentFpsTenths",
      "gameSampleCount",
      "hostStyle",
      "logicalClientSize",
      "minimumClientSize",
      "overlayMedianPaintFpsTenths",
      "overlayMedianPresentFpsTenths",
      "overlaySampleCount",
      "parentHwnd",
      "sharedTextureCompletionMode",
      "sharedTextureCopyCompletedCount",
      "sharedTextureCopyFatalTimeoutCount",
      "sharedTextureCopyMaxInFlight",
      "sharedTextureCopyRendererMaxInFlight",
      "sharedTextureCopyRendererSaturationDropCount",
      "sharedTextureCopySaturationDropCount",
      "sharedTextureCopySlowCount",
      "sharedTextureCopySubmissionFailureCount",
      "sharedTextureCopyTimeoutCount",
      "targetFps",
      "targetUnsynchronizedSampleCount",
      "windowDpi"
    ],
    "live-proof runtime summary"
  );
  assert.equal(profile.runtime.backend, EXPECTED_BACKEND);
  assert.equal(profile.runtime.hostStyle, EXPECTED_HOST_STYLE);
  assert.equal(profile.runtime.parentHwnd, null);
  assert.deepEqual(profile.runtime.logicalClientSize, { height: 720, width: 1280 });
  assert.deepEqual(profile.runtime.minimumClientSize, { height: 480, width: 640 });
  assert.equal(profile.runtime.frameLatencyWaitable, true);
  assert.ok(
    Number.isSafeInteger(profile.runtime.frameLatencyWaitTimeoutCount) &&
      profile.runtime.frameLatencyWaitTimeoutCount >= 0 &&
      profile.runtime.frameLatencyWaitTimeoutCount <= MAX_FRAME_LATENCY_WAIT_TIMEOUT_COUNT
  );
  assert.equal(profile.runtime.deviceLostCount, 0);
  assert.equal(profile.runtime.deviceRecoveryCount, 0);
  assert.equal(profile.runtime.sharedTextureCompletionMode, EXPECTED_SHARED_TEXTURE_COMPLETION_MODE);
  for (const key of [
    "sharedTextureCopyCompletedCount",
    "sharedTextureCopyFatalTimeoutCount",
    "sharedTextureCopyMaxInFlight",
    "sharedTextureCopyRendererMaxInFlight",
    "sharedTextureCopyRendererSaturationDropCount",
    "sharedTextureCopySaturationDropCount",
    "sharedTextureCopySlowCount",
    "sharedTextureCopySubmissionFailureCount",
    "sharedTextureCopyTimeoutCount"
  ]) {
    assert.ok(Number.isSafeInteger(profile.runtime[key]) && profile.runtime[key] >= 0);
  }
  assert.equal(profile.runtime.sharedTextureCopyFatalTimeoutCount, 0);
  for (const key of ["sharedTextureCopyMaxInFlight", "sharedTextureCopyRendererMaxInFlight"]) {
    assert.ok(profile.runtime[key] <= MAX_ASYNC_SHARED_TEXTURE_COPY_IN_FLIGHT, "Receipt exceeded the two-copy limit.");
  }
  assert.equal(profile.runtime.sharedTextureCopyRendererSaturationDropCount, 0);
  assert.ok(
    profile.runtime.sharedTextureCopySaturationDropCount <=
      Math.max(
        MIN_ASYNC_SHARED_TEXTURE_SATURATION_DROP_ALLOWANCE,
        Math.ceil(
          profile.runtime.sharedTextureCopyCompletedCount *
            MAX_ASYNC_SHARED_TEXTURE_SATURATION_DROP_RATIO
        )
      )
  );
  assert.equal(profile.runtime.sharedTextureCopySubmissionFailureCount, 0);
  assert.equal(profile.runtime.sharedTextureCopyTimeoutCount, 0);
  assert.ok(profile.runtime.sharedTextureCopySlowCount <= profile.runtime.sharedTextureCopyCompletedCount);
  assert.ok(
    profile.runtime.sharedTextureCopySlowCount <=
      Math.max(
        MIN_ASYNC_SHARED_TEXTURE_SLOW_ALLOWANCE,
        Math.ceil(
          profile.runtime.sharedTextureCopyCompletedCount * MAX_ASYNC_SHARED_TEXTURE_SLOW_RATIO
        )
      )
  );
  assert.ok(Number.isSafeInteger(profile.runtime.windowDpi) && profile.runtime.windowDpi > 0);
  assert.ok(Number.isSafeInteger(profile.runtime.displayHz) && profile.runtime.displayHz > 0);
  assert.ok(Number.isSafeInteger(profile.runtime.targetFps) && profile.runtime.targetFps > 0);
  assert.ok(
    Number.isSafeInteger(profile.runtime.targetUnsynchronizedSampleCount) &&
      profile.runtime.targetUnsynchronizedSampleCount >= 0 &&
      profile.runtime.targetUnsynchronizedSampleCount <= MAX_TARGET_UNSYNCHRONIZED_SAMPLE_COUNT
  );
  assert.ok(Number.isSafeInteger(profile.runtime.gameSampleCount));
  assert.ok(Number.isSafeInteger(profile.runtime.overlaySampleCount));
  assert.ok(profile.runtime.gameSampleCount >= 3);
  assert.ok(profile.runtime.overlaySampleCount >= 3);
  for (const key of [
    "gameMedianPaintFpsTenths",
    "gameMedianSharedTextureFpsTenths",
    "gameMedianPresentFpsTenths",
    "overlayMedianPaintFpsTenths",
    "overlayMedianPresentFpsTenths"
  ]) {
    assert.ok(Number.isSafeInteger(profile.runtime[key]) && profile.runtime[key] >= 0);
  }
  assert.ok(profile.runtime.gameMedianPaintFpsTenths >= profile.runtime.targetFps * 9.5);
  assert.ok(profile.runtime.gameMedianSharedTextureFpsTenths >= profile.runtime.targetFps * 9.5, "Receipt fresh-texture FPS is below 95% of target.");
  assert.ok(profile.runtime.gameMedianPresentFpsTenths >= profile.runtime.targetFps * 9.5);
  assert.ok(profile.runtime.overlayMedianPresentFpsTenths >= profile.runtime.targetFps * 9.5);
  assert.ok(
    Math.abs(profile.runtime.targetFps - profile.runtime.displayHz) <= TARGET_DISPLAY_TOLERANCE_HZ
  );
  assertExactKeys(profile.artifacts, ["stderr", "stdout"], "live-proof artifacts");
  const legacyStderr = stderrPolicy === LEGACY_STDERR_POLICY;
  for (const name of ["stdout", "stderr"]) {
    assertExactKeys(profile.artifacts[name], name === "stderr"
      ? ["bytes", "sha256", "classification", "startupMessageCount", ...(legacyStderr ? [] : ["safeStorageWarningCount"])]
      : ["bytes", "sha256"], "live-proof " + name);
    assert.match(profile.artifacts[name].sha256, /^[a-f0-9]{64}$/);
    assert.ok(Number.isSafeInteger(profile.artifacts[name].bytes));
  }
  assert.ok(profile.artifacts.stdout.bytes > 0);
  const stderr = profile.artifacts.stderr;
  const warningCount = legacyStderr ? 0 : stderr.safeStorageWarningCount;
  assert.ok(Number.isSafeInteger(warningCount) && warningCount >= 0 && warningCount <= SAFE_STORAGE_DEPRECATION_LINES.length);
  if (stderr.classification === "empty") {
    assert.equal(stderr.bytes, 0);
    assert.equal(stderr.sha256, sha256(Buffer.alloc(0)));
    assert.equal(stderr.startupMessageCount, 0);
    assert.equal(warningCount, 0);
  } else if (stderr.classification === "valve-minidump-startup") {
    assert.equal(stderr.startupMessageCount, 2);
    assert.equal(warningCount, 0);
    assert.ok(stderr.bytes >= VALVE_STDERR_BASE_BYTES + 18 && stderr.bytes <= VALVE_STDERR_BASE_BYTES + 30);
    assert.notEqual(stderr.sha256, sha256(Buffer.alloc(0)));
  } else {
    assert.equal(legacyStderr, false);
    assert.equal(stderr.classification, "windows-startup-with-known-deprecations");
    assert.ok(warningCount > 0);
    assert.ok(stderr.startupMessageCount === 0 || stderr.startupMessageCount === 2);
    assert.ok(knownDeprecationStderrByteSizes(stderr.startupMessageCount, warningCount).has(stderr.bytes));
    assert.notEqual(stderr.sha256, sha256(Buffer.alloc(0)));
  }
}

function createSelfTestProfile(candidateBinding, index = 0) {
  const contract = PROFILE_CONTRACTS[index];
  const manualChecks = Object.fromEntries(MANUAL_CHECK_KEYS.map((key) => [key, true]));
  const installedFiles = Object.fromEntries(
    WINDOWS_RUNTIME_FILES.map((name, fileIndex) => [
      name,
      { bytes: 100 + fileIndex, sha256: String(fileIndex + 1).repeat(64) }
    ])
  );
  return {
    name: contract.name,
    suite: contract.suite,
    candidateBindingSha256: candidateBinding.bindingSha256,
    evidenceManifestSha256: "4".repeat(64),
    evidenceSha256: "5".repeat(64),
    caseIds: contract.cases.map((entry) => entry.id),
    caseCount: contract.cases.length,
    activeCaseCount: contract.activeCaseCount,
    cleanCaseCount: contract.cases.length,
    crashCount: 0,
    passed: true,
    installedRuntime: {
      packageName: "steam-bridge",
      packageVersion: candidateBinding.package.version,
      packageBinding: {
        kind: "steam-bridge-windows-consumer-package-binding",
        schemaVersion: 1,
        metadataPolicy: "normal-install-exact-bytes-v1",
        packageName: "steam-bridge",
        packageVersion: candidateBinding.package.version,
        tarball: { size: 1, sha256: candidateBinding.package.tarballSha256 },
        contentFingerprint: {
          schemaVersion: 1,
          algorithm: "steam-bridge-windows-bundle-content-v1",
          fileCount: 2,
          totalSize: 7,
          sha256: "6".repeat(64)
        }
      },
      files: installedFiles
    },
    runtime: {
      backend: EXPECTED_BACKEND,
      hostStyle: EXPECTED_HOST_STYLE,
      parentHwnd: null,
      logicalClientSize: { height: 720, width: 1280 },
      minimumClientSize: { height: 480, width: 640 },
      windowDpi: 216,
      displayHz: 60,
      targetFps: 60,
      gameSampleCount: 3,
      gameMedianPaintFpsTenths: 599,
      gameMedianSharedTextureFpsTenths: 599,
      gameMedianPresentFpsTenths: 599,
      overlaySampleCount: 3,
      overlayMedianPaintFpsTenths: 598,
      overlayMedianPresentFpsTenths: 598,
      frameLatencyWaitable: true,
      frameLatencyWaitTimeoutCount: 0,
      deviceLostCount: 0,
      deviceRecoveryCount: 0,
      sharedTextureCompletionMode: EXPECTED_SHARED_TEXTURE_COMPLETION_MODE,
      sharedTextureCopyCompletedCount: 300,
      sharedTextureCopySubmissionFailureCount: 0,
      sharedTextureCopyTimeoutCount: 0,
      sharedTextureCopyFatalTimeoutCount: 0,
      sharedTextureCopySaturationDropCount: 1,
      sharedTextureCopyRendererSaturationDropCount: 0,
      sharedTextureCopyMaxInFlight: 2,
      sharedTextureCopyRendererMaxInFlight: 2,
      sharedTextureCopySlowCount: 1,
      targetUnsynchronizedSampleCount: 0
    },
    artifacts: {
      stdout: { bytes: 200, sha256: "6".repeat(64) },
      stderr: inspectStderr(Buffer.alloc(0))
    },
    manualChecks,
    qa: {
      actualGame: true,
      actualSteamClient: true,
      developmentToolsOpen: false,
      ordinaryOverlayOnly: true,
      purchaseOrSubscriptionAuthorized: false,
      steamClientStable: true
    }
  };
}

function selfTest() {
  const candidateBinding = createCandidateBinding({
    schemaVersion: 2,
    target: "x86_64-pc-windows-msvc",
    package: {
      name: "steam-bridge",
      version: "1.2.3",
      tarball: { sha256: "1".repeat(64) },
      nativeBinding: { methodCount: 1130, methodsSha256: "2".repeat(64) }
    },
    electronBuilder: { electronVersion: "43.1.0" },
    finalBundle: {
      archive: {
        sha256: "3".repeat(64),
        rootDirectory: "win-unpacked",
        fileCount: 2,
        totalSize: 7
      },
      contentFingerprint: {
        schemaVersion: 1,
        algorithm: "steam-bridge-windows-bundle-content-v1",
        fileCount: 2,
        totalSize: 7,
        sha256: "4".repeat(64)
      }
    },
    signing: {
      required: true,
      expectedPublisherSubjectConfigured: true,
      expectedPublisherThumbprintConfigured: true,
      publisherMatches: { appExecutable: true, nativeAddon: true }
    },
    release: { gitCommit: "5".repeat(40), gitRefName: "v1.2.3" }
  });
  const profile = createSelfTestProfile(candidateBinding);
  const receipt = assembleLiveProofReceipt(
    candidateBinding,
    [profile],
    "2026-07-21T00:00:00.000Z",
    true
  );
  validateLiveProofReceipt(JSON.parse(JSON.stringify(receipt)), candidateBinding);
  assert.throws(
    () => validateLiveProofReceipt({ ...receipt, receiptSha256: "0".repeat(64) }, candidateBinding)
  );
  const popupReceipt = JSON.parse(JSON.stringify(receipt));
  popupReceipt.profiles[0].runtime.hostStyle = "owned-popup";
  assert.throws(() => validateLiveProofReceipt(popupReceipt, candidateBinding));
  const failedProfile = JSON.parse(JSON.stringify(profile));
  failedProfile.passed = false;
  assert.throws(() =>
    validateLiveProofReceipt(
      assembleLiveProofReceipt(candidateBinding, [failedProfile], "2026-07-21T00:00:00.000Z", true),
      candidateBinding
    )
  );
  const saturatedProfile = JSON.parse(JSON.stringify(profile));
  saturatedProfile.runtime.sharedTextureCopySaturationDropCount = 17;
  assert.throws(() =>
    validateLiveProofReceipt(
      assembleLiveProofReceipt(
        candidateBinding,
        [saturatedProfile],
        "2026-07-21T00:00:00.000Z",
        true
      ),
      candidateBinding
    )
  );
  const excessiveSlowCopyProfile = JSON.parse(JSON.stringify(profile));
  excessiveSlowCopyProfile.runtime.sharedTextureCopySlowCount = 9;
  assert.throws(() =>
    validateLiveProofReceipt(
      assembleLiveProofReceipt(
        candidateBinding,
        [excessiveSlowCopyProfile],
        "2026-07-21T00:00:00.000Z",
        true
      ),
      candidateBinding
    )
  );
  for (const key of ["sharedTextureCopyMaxInFlight", "sharedTextureCopyRendererMaxInFlight"]) {
    const excessiveDepthProfile = structuredClone(profile);
    excessiveDepthProfile.runtime[key] = 3;
    assert.throws(() => validateLiveProofReceipt(assembleLiveProofReceipt(
      candidateBinding, [excessiveDepthProfile], "2026-07-21T00:00:00.000Z", true
    ), candidateBinding), /two-copy/, key);
  }
  for (const freshFpsTenths of [0, 46, 569, null, "599"]) {
    const staleProfile = structuredClone(profile);
    staleProfile.runtime.gameMedianSharedTextureFpsTenths = freshFpsTenths;
    assert.throws(() => validateLiveProofReceipt(assembleLiveProofReceipt(
      candidateBinding, [staleProfile], "2026-07-21T00:00:00.000Z", true
    ), candidateBinding));
  }
  runGeneratorSelfTest();
}

function runGeneratorSelfTest() {
  const canonicalTemporaryDirectory = fs.realpathSync.native(os.tmpdir());
  const tempRoot = fs.mkdtempSync(
    path.join(canonicalTemporaryDirectory, "steam-bridge-standalone-proof-")
  );
  let linkedParent;
  try {
    const candidateDirectory = path.join(tempRoot, "candidate");
    const consumerDirectory = path.join(tempRoot, "consumer");
    const evidenceDirectory = path.join(tempRoot, "evidence");
    fs.mkdirSync(candidateDirectory);
    fs.mkdirSync(consumerDirectory);
    fs.mkdirSync(evidenceDirectory);
    fs.writeFileSync(path.join(candidateDirectory, "candidate.bin"), "candidate");
    const runtimeBytes = {
      "steam_bridge_native.win32-x64-msvc.node": Buffer.from("native"),
      "steam_api64.dll": Buffer.from("steam"),
      "sdkencryptedappticket64.dll": Buffer.from("ticket")
    };
    fs.writeFileSync(
      path.join(consumerDirectory, "package.json"),
      JSON.stringify({ name: "steam-bridge", version: "1.2.3" })
    );
    for (const [name, bytes] of Object.entries(runtimeBytes)) {
      fs.writeFileSync(path.join(consumerDirectory, name), bytes);
    }
    fs.mkdirSync(path.join(consumerDirectory, "dist"));
    fs.mkdirSync(path.join(consumerDirectory, "templates"));
    fs.writeFileSync(path.join(consumerDirectory, "dist", "electron.js"), "canonical producer");
    fs.writeFileSync(path.join(consumerDirectory, "templates", "electron-input-preload.cjs"), "canonical preload");
    const tarball = path.join(tempRoot, "candidate.tgz");
    const packagedTar = path.join(__dirname, "windows-consumer-tar.cjs");
    const tar = fs.existsSync(packagedTar) ? require(packagedTar) : require("tar");
    createCandidateArchive(tar, { cwd: consumerDirectory, file: tarball, gzip: true, portable: true, noMtime: true, prefix: "package" },
      ["package.json", ...Object.keys(runtimeBytes), "dist/electron.js", "templates/electron-input-preload.cjs"]);
    const tarballBytes = fs.readFileSync(tarball);
    const fingerprint = fingerprintCandidateDirectory(candidateDirectory);
    const audit = {
      schemaVersion: 2,
      target: "x86_64-pc-windows-msvc",
      package: {
        name: "steam-bridge",
        version: "1.2.3",
        tarball: { sha256: sha256(tarballBytes), size: tarballBytes.length },
        nativeBinding: { methodCount: 1130, methodsSha256: "2".repeat(64) }
      },
      electronBuilder: { electronVersion: "43.1.0" },
      finalBundle: {
        archive: {
          sha256: "3".repeat(64),
          rootDirectory: "win-unpacked",
          fileCount: fingerprint.fileCount,
          totalSize: fingerprint.totalSize
        },
        contentFingerprint: fingerprint,
        files: Object.fromEntries(
          Object.entries(runtimeBytes).map(([name, bytes]) => [
            name,
            { sha256: sha256(bytes) }
          ])
        )
      },
      signing: {
        required: true,
        expectedPublisherSubjectConfigured: true,
        expectedPublisherThumbprintConfigured: true,
        publisherMatches: { appExecutable: true, nativeAddon: true }
      },
      release: { gitCommit: "5".repeat(40), gitRefName: "v1.2.3" }
    };
    const auditPath = path.join(tempRoot, "audit.json");
    fs.writeFileSync(auditPath, JSON.stringify(audit));
    const candidateBinding = createCandidateBinding(audit);
    const sample = {
      intervalMs: 1000,
      phase: "game",
      display: { hz: 60 },
      targetFps: 60,
      gameSurface: { paintFps: 59.9, sharedTextureFps: 59.9 },
      nativePresenter: {
        presentFps: 59.9,
        frameLatencyWaitable: true,
        frameLatencyWaitTimeoutCount: 0,
        deviceLost: false,
        deviceLostCount: 0,
        deviceRecoveryCount: 0,
        sharedTextureCopySlowCount: 1,
        sharedTextureCopy: {
          completionMode: EXPECTED_SHARED_TEXTURE_COMPLETION_MODE,
          completedCount: 300,
          submissionFailureCount: 0,
          timeoutCount: 0,
          fatalTimeoutCount: 0,
          inFlight: 1,
          maxInFlight: 2,
          saturationDropCount: 1,
          rendererInFlight: 1,
          rendererMaxInFlight: 2,
          rendererSaturationDropCount: 0
        }
      },
      nativeHost: {
        backend: EXPECTED_BACKEND,
        rendererBackend: EXPECTED_BACKEND,
        hostStyle: EXPECTED_HOST_STYLE,
        parentHwnd: null,
        minimized: false,
        logicalClientSize: { height: 720, width: 1280 },
        minimumClientSize: { height: 480, width: 640 },
        windowDpi: 216
      }
    };
    const targetTransitionSample = {
      ...sample,
      targetFps: 1,
      gameSurface: { paintFps: 1 },
      nativePresenter: {
        ...sample.nativePresenter,
        presentFps: 1,
        sharedTextureCopy: { ...sample.nativePresenter.sharedTextureCopy, completedCount: 299 }
      }
    };
    const withCompletedCount = (value, completedCount) => ({
      ...value,
      nativePresenter: {
        ...value.nativePresenter,
        sharedTextureCopy: { ...value.nativePresenter.sharedTextureCopy, completedCount }
      }
    });
    const gameSampleLines = Array.from(
      { length: 3 },
      (_, index) =>
        "[steam-native-host-fps] " + JSON.stringify(withCompletedCount(sample, 300 + index))
    );
    const overlaySamples = Array.from({ length: 3 }, (_, index) =>
      withCompletedCount(
        {
          ...sample,
          phase: "overlay",
          overlayActive: true,
          gameSurface: { ...sample.gameSurface, paintFps: 0, sharedTextureFps: 0 }
        },
        303 + index
      )
    );
    const overlaySampleLines = overlaySamples.map(
      (overlaySample) => "[steam-native-host-fps] " + JSON.stringify(overlaySample)
    );
    const stdout = [
      "[steam-native-host] first Electron shared texture",
      "[steam-native-host] fullscreen on",
      "[steam-native-host] fullscreen off",
      "[steam-native-host] renderer paused while minimized",
      "[steam-native-host] renderer resumed after minimize",
      "[steam-overlay-activated] {\"active\":true}",
      "[steam-overlay-activated] {\"active\":false}",
      "[steam-native-host-overlay-open] {\"dialog\":\"Friends\",\"source\":\"qa-menu\"}",
      "[steam-native-host-renderer] viewport 1280x720 -> 1100x620 {}",
      "[steam-native-host-fps] " + JSON.stringify(targetTransitionSample),
      ...gameSampleLines,
      ...overlaySampleLines
    ].join("\n");
    fs.writeFileSync(path.join(evidenceDirectory, "stdout.log"), stdout);
    fs.writeFileSync(path.join(evidenceDirectory, "stderr.log"), "");
    const evidencePath = path.join(evidenceDirectory, "evidence.json");
    fs.writeFileSync(
      evidencePath,
      JSON.stringify({
        kind: EVIDENCE_KIND,
        schemaVersion: EVIDENCE_SCHEMA_VERSION,
        generatedAt: "2026-07-21T00:00:00.000Z",
        candidateBindingSha256: candidateBinding.bindingSha256,
        logs: { stdout: "stdout.log", stderr: "stderr.log" },
        manualChecks: Object.fromEntries(MANUAL_CHECK_KEYS.map((key) => [key, true])),
        qa: {
          actualGame: true,
          actualSteamClient: true,
          developmentToolsOpen: false,
          ordinaryOverlayOnly: true,
          purchaseOrSubscriptionAuthorized: false,
          steamClientStable: true
        }
      })
    );
    const options = {
      auditManifest: auditPath,
      tarball,
      candidateDirectory,
      consumerPackageDirectory: consumerDirectory,
      evidence: evidencePath,
      output: path.join(tempRoot, "receipt.json")
    };
    const generatedReceipt = validateLiveProofReceipt(
      generateLiveProofReceipt(options),
      candidateBinding
    );
    assert.equal(generatedReceipt.profiles[0].runtime.targetUnsynchronizedSampleCount, 1);
    const producerPath = path.join(consumerDirectory, "dist", "electron.js");
    fs.writeFileSync(producerPath, "different producer");
    assert.throws(() => generateLiveProofReceipt(options), /Complete consumer package differs/);
    fs.writeFileSync(producerPath, "canonical producer");
    const preloadPath = path.join(consumerDirectory, "templates", "electron-input-preload.cjs");
    fs.unlinkSync(preloadPath);
    assert.throws(() => generateLiveProofReceipt(options), /Complete consumer package differs/);
    fs.writeFileSync(preloadPath, "canonical preload");
    const syntheticAccount = "1234567890" + "1234567";
    const startupLines = [
      "Setting breakpad minidump AppID = 480",
      "SteamInternal_SetMinidumpSteamID:  Caching Steam ID:  " + syntheticAccount + " [API loaded no]"
    ];
    const legacyReceipt = receipt => {
      const legacy = structuredClone(receipt);
      legacy.proofContract.stderrPolicy = LEGACY_STDERR_POLICY;
      for (const profile of legacy.profiles) delete profile.artifacts.stderr.safeStorageWarningCount;
      const { receiptSha256, ...base } = legacy;
      legacy.receiptSha256 = hashCanonicalJson(RECEIPT_HASH_DOMAIN, base);
      return legacy;
    };
    for (const newline of ["\n", "\r\n"]) {
      for (const suffix of ["", newline]) {
        const stderr = startupLines.join(newline) + suffix;
        fs.writeFileSync(path.join(evidenceDirectory, "stderr.log"), stderr);
        const accepted = validateLiveProofReceipt(generateLiveProofReceipt(options), candidateBinding);
        assert.deepEqual(accepted.profiles[0].artifacts.stderr, {
          bytes: Buffer.byteLength(stderr), sha256: sha256(Buffer.from(stderr)),
          classification: "valve-minidump-startup", startupMessageCount: 2, safeStorageWarningCount: 0
        });
        validateLiveProofReceipt(legacyReceipt(accepted), candidateBinding);
        assert.ok(!JSON.stringify(accepted).includes(syntheticAccount), "Receipt must not contain the raw account ID.");
        for (const mutate of [
          value => { value.classification = "other"; },
          value => { value.bytes = 0; },
          value => { value.bytes = VALVE_STDERR_BASE_BYTES + 31; },
          value => { value.startupMessageCount = 3; },
          value => { value.sha256 = sha256(Buffer.alloc(0)); },
          value => { value.accountId = syntheticAccount; }
        ]) {
          const invalidProfile = structuredClone(accepted.profiles[0]);
          mutate(invalidProfile.artifacts.stderr);
          assert.throws(() => validateLiveProofReceipt(assembleLiveProofReceipt(
            candidateBinding, [invalidProfile], "2026-07-21T00:00:00.000Z", true
          ), candidateBinding));
        }
      }
    }
    const startup = startupLines.join("\n");
    for (let mask = 1; mask < 2 ** SAFE_STORAGE_DEPRECATION_LINES.length; mask += 1) {
      const warnings = SAFE_STORAGE_DEPRECATION_LINES.filter((line, index) => (mask & (1 << index)) !== 0);
      for (const warningLines of [warnings, [...warnings].reverse()]) {
        for (const withStartup of [false, true]) {
          for (const newline of ["\n", "\r\n"]) {
            for (const suffix of ["", newline]) {
              const stderr = [...(withStartup ? startupLines : []), ...warningLines].join(newline) + suffix;
              fs.writeFileSync(path.join(evidenceDirectory, "stderr.log"), stderr);
              const accepted = validateLiveProofReceipt(generateLiveProofReceipt(options), candidateBinding);
              assert.deepEqual(accepted.profiles[0].artifacts.stderr, {
                bytes: Buffer.byteLength(stderr),
                sha256: sha256(Buffer.from(stderr)),
                classification: "windows-startup-with-known-deprecations",
                startupMessageCount: withStartup ? 2 : 0,
                safeStorageWarningCount: warnings.length
              });
              assert.ok(!JSON.stringify(accepted).includes(syntheticAccount));
              assert.throws(() => validateLiveProofReceipt(legacyReceipt(accepted), candidateBinding));
              for (const mutate of [
                value => { value.safeStorageWarningCount = 0; },
                value => { value.safeStorageWarningCount = 4; },
                value => { value.safeStorageWarningCount = "1"; },
                value => { value.startupMessageCount = 1; },
                value => { value.classification = "empty"; },
                value => { value.classification = "valve-minidump-startup"; },
                value => { value.bytes = 0; },
                value => { value.bytes = 100000; },
                value => { value.sha256 = sha256(Buffer.alloc(0)); },
                value => { value.cdpStartupMessageCount = 1; }
              ]) {
                const invalidProfile = structuredClone(accepted.profiles[0]);
                mutate(invalidProfile.artifacts.stderr);
                assert.throws(() => validateLiveProofReceipt(assembleLiveProofReceipt(
                  candidateBinding, [invalidProfile], "2026-07-21T00:00:00.000Z", true
                ), candidateBinding));
              }
            }
          }
        }
      }
    }
    const syntheticFullStartup = startupLines[0].replace("480", "1234567") + "\r\n" +
      startupLines[1] + "\r\n" + SAFE_STORAGE_DEPRECATION_LINES.join("\n") + "\n";
    assert.equal(Buffer.byteLength(syntheticFullStartup), 529);
    fs.writeFileSync(path.join(evidenceDirectory, "stderr.log"), syntheticFullStartup);
    const acceptedFullStartup = validateLiveProofReceipt(generateLiveProofReceipt(options), candidateBinding);
    assert.deepEqual(acceptedFullStartup.profiles[0].artifacts.stderr, {
      bytes: 529,
      sha256: sha256(Buffer.from(syntheticFullStartup)),
      classification: "windows-startup-with-known-deprecations",
      startupMessageCount: 2,
      safeStorageWarningCount: 3
    });
    assert.ok(!JSON.stringify(acceptedFullStartup).includes(syntheticAccount));
    for (const warning of SAFE_STORAGE_DEPRECATION_LINES) {
      for (const stderr of [
        startup + "\n" + warning + "\n" + warning,
        warning + "\n" + startup + "\n" + warning,
        startupLines[0] + "\n" + warning + "\n" + startupLines[1],
        startup + "\n" + warning.replace("(electron)", "(node:123)"),
        startup + "\n" + warning + "\nunknown warning",
        startup + "\n" + warning + "\nDevTools listening on ws://127.0.0.1:9233/devtools/browser/12345678-1234-1234-1234-123456789012"
      ]) {
        fs.writeFileSync(path.join(evidenceDirectory, "stderr.log"), stderr);
        assert.throws(() => generateLiveProofReceipt(options), /stderr/);
      }
    }
    for (const stderr of [
      "\n", startupLines[0], startupLines[1], [...startupLines].reverse().join("\n"),
      startup + "\n" + startup, startup + "\nwarning", "warning\n" + startup,
      startup + "\n\n", startup + "\0", startup.replace("480", "4294967296"),
      startup.replace("480", "0"), startup.replace("[API loaded no]", "[API loaded yes]"),
      startup.replace(syntheticAccount, syntheticAccount + "0"), startup.replace(syntheticAccount, "0".repeat(17)),
      startup.replace("  Caching", " Caching"),
      SAFE_STORAGE_DEPRECATION_LINES[0].replace("isEncryptionAvailable", "isEncryptionAvailableSoon"),
      startup + "\n" + [...SAFE_STORAGE_DEPRECATION_LINES, SAFE_STORAGE_DEPRECATION_LINES[0]].join("\n"),
      [...startupLines].reverse().join("\n") + "\n" + SAFE_STORAGE_DEPRECATION_LINES.join("\n"),
      Buffer.from([0xff])
    ]) {
      fs.writeFileSync(path.join(evidenceDirectory, "stderr.log"), stderr);
      assert.throws(() => generateLiveProofReceipt(options), /stderr/);
    }
    fs.writeFileSync(path.join(evidenceDirectory, "stderr.log"), "");
    validateLiveProofReceipt(legacyReceipt(validateLiveProofReceipt(generateLiveProofReceipt(options), candidateBinding)), candidateBinding);
    for (const freshFps of [0, 4.6, null, "59.9"]) {
      fs.writeFileSync(path.join(evidenceDirectory, "stdout.log"), stdout.replaceAll(
        '"sharedTextureFps":59.9', '"sharedTextureFps":' + JSON.stringify(freshFps)
      ));
      assert.throws(() => generateLiveProofReceipt(options), /fresh-texture/);
    }
    for (const key of ["maxInFlight", "rendererMaxInFlight"]) {
      fs.writeFileSync(path.join(evidenceDirectory, "stdout.log"), stdout.replaceAll(
        '"' + key + '":2', '"' + key + '":3'
      ));
      assert.throws(() => generateLiveProofReceipt(options), /two-copy/);
    }
    fs.writeFileSync(path.join(evidenceDirectory, "stdout.log"), stdout);
    const slowOverlaySample = {
      ...sample,
      phase: "overlay",
      overlayActive: true,
      gameSurface: { ...sample.gameSurface, paintFps: 20 },
      nativePresenter: { ...sample.nativePresenter, presentFps: 20 }
    };
    const slowOverlayStdout = stdout.replace(
      overlaySampleLines.join("\n"),
      overlaySamples
        .map((overlaySample) =>
          "[steam-native-host-fps] " +
          JSON.stringify({
            ...slowOverlaySample,
            nativePresenter: {
              ...slowOverlaySample.nativePresenter,
              sharedTextureCopy: overlaySample.nativePresenter.sharedTextureCopy
            }
          })
        )
        .join("\n")
    );
    fs.writeFileSync(path.join(evidenceDirectory, "stdout.log"), slowOverlayStdout);
    assert.throws(() => generateLiveProofReceipt(options), /Steam overlay median/);
    fs.writeFileSync(
      path.join(evidenceDirectory, "stdout.log"),
      stdout.replace(
        "[steam-native-host-overlay-open] {\"dialog\":\"Friends\",\"source\":\"qa-menu\"}",
        "[steam-native-host] user shortcut opened Friends"
      )
    );
    assert.throws(
      () => generateLiveProofReceipt(options),
      /steam-native-host-overlay-open/,
      "A physical shortcut must not be required for repeatable release proof."
    );
    fs.writeFileSync(
      path.join(evidenceDirectory, "stdout.log"),
      stdout.replaceAll(
        '"frameLatencyWaitTimeoutCount":0',
        `"frameLatencyWaitTimeoutCount":${MAX_FRAME_LATENCY_WAIT_TIMEOUT_COUNT + 1}`
      )
    );
    assert.throws(
      () => generateLiveProofReceipt(options),
      /bounded menu-transition allowance/
    );
    fs.writeFileSync(
      path.join(evidenceDirectory, "stdout.log"),
      stdout.replaceAll(
        `"completionMode":"${EXPECTED_SHARED_TEXTURE_COMPLETION_MODE}"`,
        '"completionMode":"d3d11-query-legacy-only"'
      )
    );
    assert.throws(() => generateLiveProofReceipt(options));
    fs.writeFileSync(
      path.join(evidenceDirectory, "stdout.log"),
      stdout.replaceAll('"timeoutCount":0', '"timeoutCount":1')
    );
    assert.throws(() => generateLiveProofReceipt(options));
    fs.writeFileSync(
      path.join(evidenceDirectory, "stdout.log"),
      stdout.replaceAll('"saturationDropCount":1', '"saturationDropCount":17')
    );
    assert.throws(() => generateLiveProofReceipt(options));
    fs.writeFileSync(
      path.join(evidenceDirectory, "stdout.log"),
      stdout.replaceAll('"sharedTextureCopySlowCount":1', '"sharedTextureCopySlowCount":9')
    );
    assert.throws(
      () => generateLiveProofReceipt(options),
      /slow completions exceeded/
    );
    fs.writeFileSync(
      path.join(evidenceDirectory, "stdout.log"),
      stdout.replace(
        "[steam-native-host-fps] " + JSON.stringify(targetTransitionSample),
        Array.from(
          { length: MAX_TARGET_UNSYNCHRONIZED_SAMPLE_COUNT + 1 },
          () => "[steam-native-host-fps] " + JSON.stringify(targetTransitionSample)
        ).join("\n")
      )
    );
    assert.throws(
      () => generateLiveProofReceipt(options),
      /target\/display transition sample count exceeded/
    );
    fs.writeFileSync(path.join(evidenceDirectory, "stdout.log"), stdout);
    const linkedConsumer = path.join(tempRoot, "linked-consumer");
    fs.symlinkSync(consumerDirectory, linkedConsumer, process.platform === "win32" ? "junction" : "dir");
    assert.throws(
      () => generateLiveProofReceipt({ ...options, consumerPackageDirectory: linkedConsumer }),
      /real registry\/tarball install/
    );
    linkedParent = tempRoot + "-linked-parent";
    fs.symlinkSync(tempRoot, linkedParent, process.platform === "win32" ? "junction" : "dir");
    assert.throws(
      () => generateLiveProofReceipt({
        ...options,
        consumerPackageDirectory: path.join(linkedParent, "consumer")
      }),
      /must not traverse a junction or reparse point/
    );
  } finally {
    if (linkedParent) {
      fs.rmSync(linkedParent, { recursive: true, force: true });
    }
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

function readEvidenceFile(root, relativePath, label) {
  assert.equal(typeof relativePath, "string", label + " path must be a string.");
  assert.ok(relativePath && !path.isAbsolute(relativePath), label + " path must be relative.");
  const resolved = path.resolve(root, relativePath);
  assertPathInside(root, resolved, label);
  return { bytes: readStableRealFile(root, resolved, label) };
}

function readStableRealJson(root, filePath, label) {
  const bytes = readStableRealFile(root, filePath, label);
  assert.ok(bytes.length <= MAX_JSON_BYTES, label + " exceeds the size limit.");
  try {
    return { bytes, value: JSON.parse(bytes.toString("utf8")) };
  } catch (error) {
    throw new Error("Invalid " + label + " JSON.", { cause: error });
  }
}

function readStableRealFile(root, filePath, label) {
  const resolvedRoot = fs.realpathSync.native(path.resolve(root));
  const resolvedFile = path.resolve(filePath);
  const stat = fs.lstatSync(resolvedFile);
  assert.equal(stat.isSymbolicLink(), false, label + " must not be a symbolic link or junction.");
  const realFile = fs.realpathSync.native(resolvedFile);
  assert.equal(normalizePath(realFile), normalizePath(resolvedFile), label + " traversed a reparse point.");
  assertPathInside(resolvedRoot, realFile, label);
  return readStableFile(realFile, label);
}

function readStableJson(filePath, label) {
  const bytes = readStableFile(filePath, label);
  assert.ok(bytes.length <= MAX_JSON_BYTES, label + " exceeds the size limit.");
  let value;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    throw new Error("Invalid " + label + " JSON.", { cause: error });
  }
  return { bytes, value };
}

function readStableFile(filePath, label) {
  const before = fs.statSync(filePath, { bigint: true });
  assert.ok(before.isFile(), "Missing " + label + ": " + filePath);
  const bytes = fs.readFileSync(filePath);
  const after = fs.statSync(filePath, { bigint: true });
  assert.equal(before.size, after.size, label + " changed while read.");
  assert.equal(before.mtimeNs, after.mtimeNs, label + " changed while read.");
  assert.equal(BigInt(bytes.length), after.size, label + " size changed while read.");
  return bytes;
}

function writePrivateJson(filePath, value) {
  assert.equal(fs.existsSync(filePath), false, "Receipt output already exists.");
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + os.EOL, {
    encoding: "utf8",
    flag: "wx",
    mode: 0o600
  });
}

function assertOutputOutsideInputs(outputPath, roots) {
  for (const root of roots) {
    const resolvedRoot = path.resolve(root);
    assert.ok(
      normalizePath(outputPath) !== normalizePath(resolvedRoot) &&
        !normalizePath(outputPath).startsWith(normalizePath(resolvedRoot) + path.sep),
      "Receipt output must be outside candidate, consumer, and evidence inputs."
    );
  }
}

function assertPathInside(root, target, label) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  assert.ok(relative && !relative.startsWith("..") && !path.isAbsolute(relative), label + " escaped its root.");
}

function assertExactKeys(value, expected, label) {
  assert.ok(value && typeof value === "object" && !Array.isArray(value), label + " must be an object.");
  assert.deepEqual(Object.keys(value).sort(), [...expected].sort(), label + " keys differ.");
}

function assertIsoTimestamp(value, label) {
  assert.equal(typeof value, "string", label + " must be a string.");
  assert.equal(new Date(value).toISOString(), value, label + " must be canonical ISO-8601.");
}

function normalizePath(value) {
  return path.resolve(value).toLowerCase();
}

function sha256(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

module.exports = {
  PROFILE_CONTRACTS,
  RECEIPT_KIND,
  RECEIPT_SCHEMA_VERSION,
  assembleLiveProofReceipt,
  createSelfTestProfile,
  generateLiveProofReceipt,
  readAndValidateLiveProofReceipt,
  validateLiveProofReceipt
};
