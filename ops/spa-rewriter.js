// CloudFront viewer-request function agenticwellness-spa-rewriter.
function handler(event) {
  var request = event.request;
  var uri = request.uri;

  if (uri === "/.well-known/apple-app-site-association") return request;

  if (uri === "/") {
    request.uri = "/index.html";
    return request;
  }

  var clean = uri;
  if (clean.charAt(clean.length - 1) === "/") {
    clean = clean.substring(0, clean.length - 1);
  }

  var idx = clean.lastIndexOf("/");
  var lastSegment = clean.substring(idx + 1);

  if (lastSegment.indexOf(".") === -1) {
    request.uri = "/index.html";
  }

  return request;
}
