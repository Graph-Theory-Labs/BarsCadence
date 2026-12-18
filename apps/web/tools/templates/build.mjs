/**
 * Writes every template into src/app/storage/templates/. Run with
 * `npm run templates` in apps/web after changing a generator. Templates
 * are generated, never edited by hand: ids and seeds come from names, so
 * regenerating an unchanged template gives the same file.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "..", "..", "src", "app", "storage", "templates");

const generators = ["latin", "rock", "pop", "metal", "rap", "classical", "jazz", "funk", "electronic", "waltz", "blues", "ballad", "prog", "cooljazz", "polka", "thegrid", "overgrown", "fallow", "flamenco"];

for (const name of generators) {
    const { default: build } = await import(`./${name}.mjs`);
    const model = build();
    const file = path.join(outDir, `${model.songFramework.songFrameworkShortName}Template.json`);
    fs.writeFileSync(file, JSON.stringify(model, null, 4) + "\n");
    const blocks = model.songBlocks.flatMap((section) => Object.values(section.instrumentTracks).flat());
    console.log(`${path.basename(file).padEnd(24)} ${model.songBlocks.length} sections, ${model.songFramework.songBlockIds.length} in order, `
        + `${model.instruments.length} instruments, ${blocks.length} blocks`);
}
