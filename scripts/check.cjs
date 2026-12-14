/* Syntax and local entry-point references; run with npm run check. */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(directory, entry.name);
    return entry.isDirectory() ? files(name) : [name];
  });
}
for (const file of ["assets/js", "scripts", "tests"].flatMap((dir) =>
  files(path.join(root, dir)),
)) {
  if (!/\.c?js$/.test(file)) continue;
  const result = spawnSync(process.execPath, ["--check", file], {
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
let checked = 0;
for (const entry of ["index.html", "admin.html"]) {
  for (const match of fs
    .readFileSync(path.join(root, entry), "utf8")
    .matchAll(/\b(?:src|href)="([^"]+)"/g)) {
    const reference = match[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(reference)) continue;
    const target = path.resolve(root, reference.split(/[?#]/)[0]);
    if (!target.startsWith(root + path.sep) || !fs.existsSync(target))
      throw new Error(`${entry}: missing local resource ${reference}`);
    checked++;
  }
}
console.log(`JavaScript syntax and ${checked} local HTML references checked.`);
