import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const directory = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(directory, "PinChangePanel.jsx"), "utf8");

test("DRIVER PIN değişikliği API'nin döndürdüğü yeni oturum token'ını kullanır", () => {
  assert.match(source, /const \{ token, setToken, loadMe \} = useSession\(\)/);
  assert.match(source, /const result = await changeDriverPin/);
  assert.match(source, /const nextToken = String\(result\?\.token \|\| token\)/);
  assert.match(source, /if \(result\?\.token\) setToken\(result\.token\)/);
  assert.match(source, /await loadMe\(nextToken\)/);
});
