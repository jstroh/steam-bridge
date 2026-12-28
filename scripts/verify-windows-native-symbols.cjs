const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const repoRoot = path.resolve(__dirname, "..");
const cliDirectory = path.join(repoRoot, "node_modules", "@sentry", "cli");
const cliPackage = JSON.parse(fs.readFileSync(path.join(cliDirectory, "package.json"), "utf8"));
const sentryCli = path.resolve(cliDirectory, cliPackage.bin.sentry);

if (process.argv.includes("--self-test")) {
  assert.ok(fs.statSync(sentryCli).isFile());
  const debugId = "e3e78d87-2bfc-44a6-83bb-53658b54d40b-1";
  const object = { debugId: debugId.toUpperCase(), arch: "x86_64", fileFormat: "pe" };
  const report = (objects, usable = true) => JSON.stringify({ objects, usable });
  assert.equal(parseDebugId(report([object]), "pe"), debugId);
  assert.equal(parseDebugId(report([{ ...object, fileFormat: "pdb" }]), "pdb"), debugId);
  assert.throws(() => parseDebugId(report([]), "pe"), /exactly one/);
  assert.throws(() => parseDebugId(report([object, object]), "pe"), /exactly one/);
  assert.throws(() => parseDebugId(report([object], false), "pe"), /usable/);
  assert.throws(() => parseDebugId(report([object]), "pdb"), /format/);
  assert.throws(() => parseDebugId(report([{ ...object, arch: "arm64" }]), "pe"), /architecture/);
  assert.throws(() => parseDebugId(report([{ ...object, debugId: "" }]), "pe"), /debug ID/);
  assert.throws(() => parseDebugId(report([{ ...object, debugId: "00000000-0000-0000-0000-000000000000-1" }]), "pe"), /debug ID/);
  console.log("Windows native symbol verifier self-test passed.");
  process.exit(0);
}

const addonPath = requiredPath("--addon");
const pdbPath = requiredPath("--pdb");
const addonDebugId = inspectDebugFile(addonPath, "pe");
const pdbDebugId = inspectDebugFile(pdbPath, "pdb");

assert.equal(
  pdbDebugId,
  addonDebugId,
  `Windows addon and PDB debug IDs do not match: addon=${addonDebugId} pdb=${pdbDebugId}`
);

console.log(`Verified Windows addon/PDB debug ID ${addonDebugId}.`);

function requiredPath(name) {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  if (!value) {
    throw new Error(`Missing required ${name} path.`);
  }
  const resolved = path.resolve(value);
  const stat = fs.lstatSync(resolved);
  if (!stat.isFile() || stat.size === 0) {
    throw new Error(`${resolved} is not a non-empty regular file.`);
  }
  return resolved;
}

function inspectDebugFile(filePath, format) {
  const result = spawnSync(process.execPath, [sentryCli, "debug-file", "check", "--json", filePath], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: false
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(
      [`Sentry CLI could not inspect ${filePath}.`, result.stderr?.trim(), result.stdout?.trim()]
        .filter(Boolean)
        .join("\n")
    );
  }
  return parseDebugId(result.stdout, format);
}

function parseDebugId(output, format) {
  const { usable, objects } = JSON.parse(output);
  assert.equal(usable, true, "Debug file is not usable.");
  assert.ok(Array.isArray(objects) && objects.length === 1, "Expected exactly one debug object.");
  const { arch, fileFormat, debugId } = objects[0];
  assert.equal(fileFormat, format, "Unexpected debug file format.");
  assert.equal(arch, "x86_64", "Unexpected debug file architecture.");
  assert.match(debugId, /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}(?:-[\da-f]{1,8})?$/i, "Invalid debug ID.");
  assert.ok(!debugId.startsWith("00000000-0000-0000-0000-000000000000"), "Missing debug ID.");
  return debugId.toLowerCase();
}
