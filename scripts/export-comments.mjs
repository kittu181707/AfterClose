import { writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { scan, github } from "../server/github.mjs";
import { collect } from "./sample.mjs";
const [file, ...args] = process.argv.slice(2);
const repos = args.filter((x) => x !== "--gh");
if (!file || !repos.length)
  throw Error(
    "Usage: node scripts/export-comments.mjs labels.json [--gh] owner/repo ...",
  );
async function cli(path) {
  const { stdout } = await promisify(execFile)(
    "gh",
    ["api", "--hostname", "github.com", path],
    { maxBuffer: 20_000_000, timeout: 30000 },
  );
  return JSON.parse(stdout);
}
const sample = new Map();
for (const repo of repos) {
  let data;
  try {
    data = await scan(repo, {}, args.includes("--gh") ? cli : github);
  } catch (e) {
    if (e.status !== 404) throw e;
    console.error("Skipping missing or renamed source", repo);
    continue;
  }
  collect(sample, data);
  console.error(repo, sample.size);
  if (sample.size === 100) break;
}
if (sample.size < 100)
  throw Error(
    "Fewer than 100 unique comments. Supply more public repositories.",
  );
await writeFile(file, JSON.stringify([...sample.values()], null, 2) + "\n", {
  flag: "wx",
});
