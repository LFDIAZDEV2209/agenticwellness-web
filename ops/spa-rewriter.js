// CloudFront viewer-request function agenticwellness-spa-rewriter.
// 1. Host canónico: el apex, www y cualquier otro host redirigen con 301 a
//    vita.agenticwellness.ai conservando ruta y query. /.well-known/ se sirve
//    en todos los hosts: Apple no sigue redirecciones al leer la asociación.
// 2. Fallback SPA: rutas sin extensión -> /index.html.
var CANONICAL_HOST = "vita.agenticwellness.ai";

function queryString(qs) {
  var parts = [];
  for (var key in qs) {
    var entry = qs[key];
    if (entry.multiValue) {
      for (var i = 0; i < entry.multiValue.length; i++) {
        parts.push(key + "=" + entry.multiValue[i].value);
      }
    } else {
      parts.push(entry.value === "" ? key : key + "=" + entry.value);
    }
  }
  return parts.length ? "?" + parts.join("&") : "";
}

function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var host = request.headers && request.headers.host ? request.headers.host.value : CANONICAL_HOST;

  if (uri.indexOf("/.well-known/") === 0) return request;

  if (host !== CANONICAL_HOST) {
    return {
      statusCode: 301,
      statusDescription: "Moved Permanently",
      headers: {
        location: { value: "https://" + CANONICAL_HOST + uri + queryString(request.querystring || {}) },
        "cache-control": { value: "public, max-age=3600" },
      },
    };
  }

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
