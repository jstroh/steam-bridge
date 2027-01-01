const { execFileSync } = require("node:child_process");

function checkGlibcVersions(file, output) {
  const references = output.split(/^Version References:\s*$/mu)[1] ?? "";
  const versions = new Set(references.match(/\bGLIBC_\S+/gu));
  if (!versions.size) {
    throw new Error(`Missing glibc version references in ${file}`);
  }
  for (const version of versions) {
    const match = version.match(/^GLIBC_2\.(\d+)(?:\.(\d+))?$/u);
    if (!match || Number(match[1]) > 31 || (Number(match[1]) === 31 && Number(match[2]) > 0)) {
      throw new Error(`${file} requires ${version}, outside the Linux release baseline of glibc 2.31`);
    }
  }
}

function verifyLinuxGlibc(file) {
  const output = execFileSync("objdump", ["-p", file], {
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "C" }
  });
  checkGlibcVersions(file, output);
}

module.exports = { checkGlibcVersions, verifyLinuxGlibc };
