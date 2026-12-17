import { probeTme } from "../core/verify/tme.js";

const u = process.argv[2] ?? "test_guitar_bot";
const p = await probeTme(u);
console.log(JSON.stringify(p, null, 2));
process.exit(0);
