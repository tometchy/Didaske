// CodeceptJS 4.x still calls require('csstoxpath') as a function.
// Upstream 2.x is ESM; Node 24 supports synchronous require of this module.
// Remove this bridge when CodeceptJS consumes the ESM default export itself.
module.exports = require('csstoxpath-upstream').default;
