// Local-only workaround: some ISP DNS servers can't resolve Neon database
// hosts (*.neon.tech), so local builds and scripts fail with ENOTFOUND.
// Load with:  NODE_OPTIONS="--require ./scripts/dns-neon-preload.cjs" <command>
// Only *.neon.tech lookups go to Cloudflare/Google DNS; everything else is
// untouched. Never needed on Cloudflare Workers (production).
const dns = require("node:dns");

const resolver = new dns.Resolver();
resolver.setServers(["1.1.1.1", "8.8.8.8"]);
const systemLookup = dns.lookup;

dns.lookup = function lookup(hostname, options, callback) {
  if (typeof options === "function") { callback = options; options = {}; }
  if (typeof options === "number") options = { family: options };
  options = options || {};
  if (typeof hostname !== "string" || !hostname.endsWith(".neon.tech")) {
    return systemLookup.call(dns, hostname, options, callback);
  }
  resolver.resolve4(hostname, (err, addresses) => {
    if (err || !addresses || addresses.length === 0) return systemLookup.call(dns, hostname, options, callback);
    if (options.all) return callback(null, addresses.map((address) => ({ address, family: 4 })));
    callback(null, addresses[0], 4);
  });
};
