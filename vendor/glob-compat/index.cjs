"use strict";

// ASAR 3 promisifies glob.glob. Rimraf 2 also calls the function directly,
// checks hasMagic and uses sync. Only these build tools use this interface.
const { callbackify } = require("node:util");
const modern = require("glob-engine");

function options(value) {
  return {
    ...value,
    nonegate: true,
    nocomment: true,
    windowsPathsNoEscape: process.platform === "win32"
  };
}

function matches(files, opts) {
  return opts?.nosort ? files : files.sort((a, b) => a.localeCompare(b, "en"));
}

const glob = callbackify(async (pattern, opts) =>
  matches(await modern.glob(pattern, options(opts)), opts)
);
glob.glob = glob;
glob.sync = (pattern, opts) => matches(modern.globSync(pattern, options(opts)), opts);
glob.hasMagic = (pattern, opts) =>
  modern.hasMagic(pattern, { ...options(opts), magicalBraces: true });

module.exports = glob;
