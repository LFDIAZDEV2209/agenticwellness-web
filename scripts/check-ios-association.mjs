import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const associationPath = "/.well-known/apple-app-site-association";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = process.argv[2] ? readFileSync(process.argv[2], "utf8") : read("ops/spa-rewriter.js");
const context = vm.createContext({});
vm.runInContext(source, context);
const rewrite = uri => context.handler({ request: { uri } }).uri;
assert.equal(rewrite(associationPath), associationPath, "CloudFront must not send Apple's request to the SPA");
for (const path of ["/", "/membresia", "/activar-membresia", "/activate-membership"])
  assert.equal(rewrite(path), "/index.html");
assert.equal(rewrite("/assets/site.js"), "/assets/site.js");
const association = JSON.parse(read("public" + associationPath));
const { PAID_WELCOME_PATHS } = await import(new URL("../src/account/paidWelcomePaths.ts", import.meta.url));
assert.deepEqual(association.applinks.details, [{
  appIDs: ["XZSSM34MU6.com.coppadresd.mobile"],
  components: Object.values(PAID_WELCOME_PATHS).map(path => ({ "/": path })),
}]);
console.log("iOS association routes and CloudFront rewrite verified.");
