import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  assertRuntimeDataVerificationMode,
  createJsonFileStore,
} from "./jsonFileStore.js";

test("concurrent first reads do not race on the initial file", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "seferpakt-json-store-"));
  try {
    const store = createJsonFileStore("service-evaluations.json", { dataDir, defaultValue: [] });
    const values = await Promise.all(Array.from({ length: 8 }, () => store.readAsync()));
    assert.equal(values.length, 8);
    assert.ok(values.every((value) => Array.isArray(value) && value.length === 0));
  } finally {
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});

test("runtime-data verification is deterministic across normal and clean-clone modes", async () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const externalDir = await fs.mkdtemp(path.join(os.tmpdir(), "seferpakt-runtime-contract-"));
  try {
    const normal = assertRuntimeDataVerificationMode(repoRoot, {});
    assert.equal(normal.dataDir, path.resolve(repoRoot, "backend", "artifacts", "runtime-data"));
    assert.equal(normal.external, false);

    const cleanClone = assertRuntimeDataVerificationMode(repoRoot, {
      CLEAN_CLONE_VERIFICATION: "1",
      RUNTIME_DATA_DIR: externalDir,
    });
    assert.equal(cleanClone.dataDir, path.resolve(externalDir));
    assert.equal(cleanClone.external, true);

    assert.throws(
      () => assertRuntimeDataVerificationMode(repoRoot, { RUNTIME_DATA_DIR: externalDir }),
      /CLEAN_CLONE_VERIFICATION=1/,
    );
    assert.throws(
      () => assertRuntimeDataVerificationMode(repoRoot, {
        CLEAN_CLONE_VERIFICATION: "1",
        RUNTIME_DATA_DIR: path.join(repoRoot, "tmp-runtime-data"),
      }),
      /inside the repository/,
    );
  } finally {
    await fs.rm(externalDir, { recursive: true, force: true });
  }
});

test("missing and extra runtime files remain isolated without path traversal", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "seferpakt-runtime-files-"));
  try {
    const extraPath = path.join(dataDir, "extra-fixture.json");
    await fs.writeFile(extraPath, "{\"fixture\":true}\n", "utf8");
    const store = createJsonFileStore("missing-fixture.json", { dataDir, defaultValue: [] });
    assert.deepEqual(await store.readAsync(), []);
    assert.deepEqual(JSON.parse(await fs.readFile(extraPath, "utf8")), { fixture: true });
    assert.throws(() => createJsonFileStore("../outside.json", { dataDir, defaultValue: [] }), /single JSON filename/);
    assert.throws(() => createJsonFileStore("nested/outside.json", { dataDir, defaultValue: [] }), /single JSON filename/);
  } finally {
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});
