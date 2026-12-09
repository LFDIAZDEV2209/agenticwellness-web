import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const associationPath = "/.well-known/apple-app-site-association";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const { PAID_WELCOME_PATHS } = await import(new URL("../src/account/paidWelcomePaths.ts", import.meta.url));
const { RESET_PASSWORD_PATHS } = await import(new URL("../src/account/resetPasswordPaths.ts", import.meta.url));
const appPaths = [...Object.values(PAID_WELCOME_PATHS), ...Object.values(RESET_PASSWORD_PATHS)];
const source = process.argv[2] ? readFileSync(process.argv[2], "utf8") : read("ops/spa-rewriter.js");
const context = vm.createContext({});
vm.runInContext(source, context);
const rewrite = uri => context.handler({ request: { uri } }).uri;
assert.equal(rewrite(associationPath), associationPath, "CloudFront must not send Apple's request to the SPA");
for (const path of ["/", "/membresia", ...appPaths, ...appPaths.map(path => path + "/")])
  assert.equal(rewrite(path), "/index.html", `${path} must retain its browser fallback`);
assert.equal(rewrite("/assets/site.js"), "/assets/site.js");
const association = JSON.parse(read("public" + associationPath));
assert.deepEqual(association.applinks.details, [{
  appIDs: ["XZSSM34MU6.com.coppadresd.mobile"],
  components: appPaths.map(path => ({ "/": path })),
}]);
console.log("iOS association routes and CloudFront rewrite verified.");
