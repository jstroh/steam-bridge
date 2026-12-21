"use strict";

const tar = require("tar-engine");

// node-gyp 12 either supplies a file or uses the result as a pipeline
// destination. Wait for extraction to finish before the pipeline resolves.
exports.extract = options => options.file
  ? tar.extract(options)
  : async input => tar.extract({ ...options, input });
