import { writeFile } from "node:fs/promises";
import { record } from "./models.mjs";

const results = await record((done, total) => console.log(`Evaluated ${done}/${total} pairs`));
await writeFile(new URL("./recorded.mjs", import.meta.url), `export default ${JSON.stringify(results, null, 2)};\n`);
console.log(results.summary);
