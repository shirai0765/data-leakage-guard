import { writeFile } from "node:fs/promises";
import { makeReport } from "./inference.mjs";
import { samplePairs, sampleCorpus } from "./sample.mjs";

const report = await makeReport({ cases: samplePairs, corpus: sampleCorpus }, false,
  id => console.log(`問題ペア ${id} を測定しました。`));
await writeFile(new URL("./sample-report.json", import.meta.url), JSON.stringify(report, null, 2) + "\n");
console.log(report.summary);
