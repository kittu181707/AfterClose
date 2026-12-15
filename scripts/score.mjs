import { readFile } from "node:fs/promises";
import { compare } from "./sample.mjs";
const rows = JSON.parse(await readFile(process.argv[2], "utf8"));
console.log(JSON.stringify(compare(rows), null, 2));
