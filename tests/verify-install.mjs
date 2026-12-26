import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import {homedir} from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const manifest=JSON.parse(fs.readFileSync(path.join(root,"manifest.json")));
const base=path.join(homedir(),".codexhost","host-extensions");
const ext=path.join(base,manifest.id);
const active=JSON.parse(fs.readFileSync(path.join(ext,"active.json")));
const enabled=JSON.parse(fs.readFileSync(path.join(base,"enabled.json")));
const installed=path.join(ext,active.generation);
const sha256=b=>createHash("sha256").update(b).digest("hex");
const index=fs.readFileSync(path.join(installed,".host-extension-generation.json"));
const entries=JSON.parse(index);
assert.equal(active.digest,sha256(index));
assert.deepEqual(entries.map(row=>row[0]),[manifest.icon,...(manifest.screenshots||[]),"manifest.json",manifest.web.entry,manifest.web.style].sort());
for(const [rel,digest] of entries){
  const file=path.join(installed,rel);
  const bytes=fs.readFileSync(file);
  assert.equal(sha256(bytes),digest);
  assert.equal(fs.statSync(file).mode&0o777,0o600);
  assert.ok(bytes.equals(fs.readFileSync(path.join(root,rel))));
  assert.ok(bytes.equals(execFileSync("/usr/bin/unzip",["-p",path.join(root,"outputs",manifest.id+".zip"),rel])));
}
assert.ok(enabled.enabled.includes(manifest.id));
console.log("✓",manifest.id,manifest.version,"enabled, source/installed/ZIP bytes and integrity index verified");
