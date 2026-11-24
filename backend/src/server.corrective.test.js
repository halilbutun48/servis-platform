import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const serverSource = fs.readFileSync(new URL("./server.js", import.meta.url), "utf8");
const nginxSource = fs.readFileSync(new URL("../../web/nginx.conf", import.meta.url), "utf8");

test("signal handlers pass a numeric exit code to shutdown", () => {
  assert.match(serverSource, /process\.on\("SIGTERM", \(\) => shutdown\(0\)\);/);
  assert.match(serverSource, /process\.on\("SIGINT", \(\) => shutdown\(0\)\);/);
});

test("HTTPS forwarding fails closed outside the configured proxy CIDR", () => {
  assert.match(serverSource, /TRUSTED_PROXY_CIDRS/);
  assert.match(serverSource, /isTrustedProxyAddress\(req\.socket\?\.remoteAddress, ENV\.TRUSTED_PROXY_CIDRS\)/);
  assert.match(serverSource, /trustedProxy && req\.secure && xf === "https"/);
});

test("frontend preserves the connector's normalized external scheme", () => {
  assert.match(nginxSource, /map \$http_cf_visitor \$seferpakt_forwarded_proto/);
  assert.match(nginxSource, /'\{"scheme":"https"\}' https;/);
  assert.match(nginxSource, /proxy_set_header X-Forwarded-Proto \$seferpakt_forwarded_proto;/);
  assert.doesNotMatch(nginxSource, /proxy_set_header X-Forwarded-Proto \$scheme;/);
  assert.doesNotMatch(nginxSource, /map \$http_x_forwarded_proto/);
});

test("frontend liveness probe is internal-only and does not bypass HTTPS", () => {
  assert.match(nginxSource, /listen 127\.0\.0\.1:8081;/);
  assert.match(nginxSource, /listen 80;[\s\S]*?location = \/_internal\/healthz[\s\S]*?return 404;/);
  assert.match(nginxSource, /location = \/_internal\/healthz/);
  assert.match(nginxSource, /return 200 "ok\\n";/);
  const dockerfile = fs.readFileSync(new URL("../../web/Dockerfile", import.meta.url), "utf8");
  assert.match(dockerfile, /127\.0\.0\.1:8081\/_internal\/healthz/);
  assert.doesNotMatch(dockerfile, /127\.0\.0\.1\/health/);
});
