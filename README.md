# Helio Lingo: offline translation and proposal localization

English <-> Malayalam and English <-> Hindi with IndicTrans2 distilled 200M (INT8 ONNX), running on the device in the browser. No translation API and no server-side inference.

The app name is Helio Lingo. The Expo slug in `app/app.json` is still `solar-translate`.

## What is different

The motivation: a small on-device model can drop or change a figure, an identifier or a safety word, or read a domain term in the wrong sense, and a reader who does not know the target language may not notice. These features aim to make some of that visible. They are not a measured accuracy gain.

- **Spec Lock**: checks that numbers, units, IDs and placeholders, negation and danger words from the source show up in the output. On a failed check it retries once with the literal values protected (negation and danger words cannot be protected this way), then warns. Danger words are checked only for English to Malayalam or Hindi. It is a presence check only and cannot detect, for example, two numbers that were swapped.
- **Sense Flip**: a domain glossary rewrites the English source before translation, and the app shows the result against the no-context translation. English sources only. The rules help some sentences and can hurt others.
- **Translate-once proposals**: template text is translated once, saved and reused. Customer and business data is filled in afterwards and never passes through the model.

## Requirements

Node 22 (tested with 22.19.0, npm 11.6.2), about 600 MB of disk for the model download plus dependencies, and a current desktop browser. Developed on Windows 11; other operating systems were not tried.

## Install and run

From the repository root:

```
cd engine && npm ci && cd ..
cd app && npm ci && cd ..
node scripts/download-models.mjs                    # needs internet once
node engine/scripts/prepare-web.mjs app/public/engine
cd app && npm run web                               # development server
```

Static build, served locally (needs Python 3):

```
cd app && npm run build:web && cd ..
python -m http.server 8099 --bind 127.0.0.1 --directory app/dist
```

Tests: `node engine/test/unit.mjs`, `node engine/test/run.mjs` (loads the models), and in `app`: `npm test`, `npm run typecheck`.

Benchmarks: `node engine/scripts/benchmark.mjs 3 1` regenerates [docs/BENCHMARKS.md](docs/BENCHMARKS.md), which includes example outputs.

## Example output

[examples/](examples/) holds a translated variant of the Solar service renewal template and a dictionary for Malayalam and for Hindi, produced by the app's engine and serialization code with the real models (run from a Node script, not reviewed by a native speaker, so expect wording errors). Table total labels are fixed seeds. Open them with "Previously saved translation".

## Models

`scripts/download-models.mjs` fetches `https://huggingface.co/<repo>/resolve/<revision>/<file>` and checks each SHA-256 against `models/*.manifest.json`. `--verify` checks the local files without network access.

### en-indic (MIT)

Repository `hari31416/indictrans2-en-indic-dist-200M-ONNX-int8`, revision `1eaa43a3fb76f382f1b22c76e56f6ab4926ad68b`. Runtime files:

| File | Bytes | SHA-256 |
| --- | --- | --- |
| decoder_model.onnx | 2037502 | `58c0fafb7ba0f343acba8643a386fab08143d49ef24472cefaecc87080f44e75` |
| decoder_shared.onnx.data | 203048944 | `902314746ac629ae2ff584709c03eecdb0b3f7be4fb70ce0ff1bfbe66f14e574` |
| decoder_with_past_model.onnx | 1850479 | `a2e9a87ff7563f5fc87fe8102188be37fb66771cf30970e649ca67be7f895497` |
| encoder_model.onnx | 831399 | `87c3d6c6fbc48d9d7081927f3bd59915d5443a06cb63460e0d3705bae74de5a9` |
| encoder_model.onnx.data | 73791488 | `71a4d119514411a3cb3f9d76d2d88d5c4eac7c8e907397d62d5b29e2468a0c16` |
| tokenizer_meta.json | 70 | `9f18574a040d815695f98ac53e7d8ca18ae38b90a339eb59301690fccfc62437` |
| tokenizer_src.json | 3906621 | `ac1930c411028ba3a7929f35bc7f62d2e5e837ca24150b661de4f4606469eeca` |
| tokenizer_tgt.json | 23869629 | `51b05cd37636765e158146534d54452be558df32c6ab06ba4caeecdd0266a580` |

### indic-en (MIT)

Repository `hari31416/indictrans2-indic-en-dist-200M-ONNX-int8`, revision `a7ecdc0ba73148c6e1d051ca372332471d8aff4f`. Runtime files:

| File | Bytes | SHA-256 |
| --- | --- | --- |
| decoder_model.onnx | 1585382 | `845cdbaf0ee97d3c8ddff249a2e2d6e475d7ae1781157fcc6d0d651405bb8dd6` |
| decoder_shared.onnx.data | 110052040 | `abe939ce4d60bcbb9744790640188686c8af084083eb50d63bdbb7266a325d9a` |
| decoder_with_past_model.onnx | 1398395 | `bcc818db56bc681fab2d50ca31b99dbcb5f82abbce4dccc92946edf5906fa86e` |
| encoder_model.onnx | 831436 | `79dd1c3d9f90f8bbd48effcc2d150616ac3a97525c8081481f14cd5095567ca6` |
| encoder_model.onnx.data | 120068096 | `6c402df00dfc45a69607e0231e1e5fd884508b19ca664836c94dd61bfa1ba137` |
| tokenizer_meta.json | 70 | `3e4a3e3131ae95cfd8a84d0de5ca1b00a06752fcebae44b3e641c909166d7d1d` |
| tokenizer_src.json | 23876630 | `d15ba1265a61b3b66122aab74e888442093a2c711f51b0f9896108661e1d346c` |
| tokenizer_tgt.json | 3899748 | `053e948b03403ad9adc43a08e7e5c5d83854fffeddf1aae85e3ca82258698575` |

The manifests also list the other files in each repository with their hashes.

## Offline verification

1. Complete the install steps while online, then build and start the static server above.
2. Run `node scripts/download-models.mjs --verify`.
3. Turn off Wi-Fi and unplug Ethernet. The loopback address `127.0.0.1` keeps working.
4. Open `http://127.0.0.1:8099` in a fresh or private window with DevTools > Network open. Translate in all four directions.
5. Every request should be to `127.0.0.1:8099`. Any other host is a failure.

These are the steps to check the claim. A recorded run of them is not part of this repository.

## Architecture

```
app/ (Expo + React Native Web)
  screens            Translate and Proposal UI
  proposal/          template schema, calculation, formatting, rendering, saved variants
  platform/          file and storage adapters (*.web.ts and native)
  engine/            translate() boundary, preservation check
        |  postMessage
engine/src
  worker.js, client.js   module web worker and its wrapper
  engine.js              sentence split, domain glossary rewrite, retry, comparison
  text.js                IndicTrans2 pre/post-processing, script conversion, placeholders
  speclock.js            extracts and re-checks numbers, units, codes, negation, danger words
  model.js               ONNX Runtime adapter, greedy decoding with KV cache
  node.js                Node loader for tests and benchmarks
engine/glossary/*.json   editable domain rules
```

`translate({ text, sourceLanguage, targetLanguage, context: { domain, useContext } })` returns `{ text, warnings, metrics, specLock, raw, alternative? }` (types in `engine/src/index.d.ts`). `text.js`, `speclock.js` and `engine.js` use no DOM, Node or ONNX APIs; the runtime and file reader are injected into `model.js`.

Proposals are translated once, saved per template, source version and locale, and rendered with customer data without loading a model.

## Model choices and improvements

- **IndicTrans2 distilled 200M**: suggested in the brief, covers Malayalam and Hindi, MIT licensed. One model per direction is shared by both languages.
- **Existing public INT8 ONNX export**: we did not fine-tune, convert or quantize anything, so there are no custom model artifacts. The export's own model card reports that INT8 output differs from FP32 on part of its fixtures.
- **onnxruntime-web WASM (CPU)**: the same model code runs in the browser worker and in Node. The worker uses one thread because multi-threaded WASM hung there in testing.
- **On top of the raw model**: domain-conditional source rewrites (English source only), placeholders for literal values, a check-and-retry step, warnings, and a with/without-context comparison. Measured effects are in the benchmarks. They are not an accuracy evaluation; for a small chrF comparison see [Accuracy](docs/BENCHMARKS.md#accuracy).

## React Native, Android, iOS, Expo and Hermes path (untested)

**Nothing in this section has been built or run on a device or emulator.** The native build of the app currently has no model: `app/src/engine/translate.ts` throws `ModelNotLoadedError`. There are no mobile benchmarks.

Proposed steps:

1. Use an Expo development build (`npx expo prebuild`, `npx expo run:android` / `run:ios`). Expo Go cannot load the native ONNX module.
2. Add `onnxruntime-react-native` and pass it as `ort` to `loadModel`. `model.js` hard-codes `executionProviders: ['wasm']`, which must become a parameter (`cpu`).
3. `readFile` currently returns whole files as `Uint8Array`, including a 203 MB weight file. On a phone, pass file paths to `InferenceSession.create` so the native runtime loads the external data, to avoid holding it in the JavaScript heap.
4. Keep models in `expo-file-system` app storage, imported or downloaded once and checked by SHA-256.
5. Verify on Hermes: `BigInt64Array`, `TextDecoder` (may need a polyfill), Unicode property regular expressions and lookbehind, and `@huggingface/tokenizers`, including its memory use with a 24 MB tokenizer file.
6. Verify that every operator in the INT8 graphs is supported by the native runtime, and compare outputs with the desktop run.
7. Run inference off the UI thread and release sessions for the unused direction under memory pressure.

## Language packs

`packs/catalog.json` and `packs/{ml,hi}/manifest.json` list version, directions, model and tokenizer paths, sizes, SHA-256 and licenses. Regenerate with `node scripts/make-packs.mjs`.

**Independent pack install, activation and removal are not implemented.** The app does not read these manifests, and `prepare-web.mjs` always copies both directions. Both languages use the same two models, so removing one language would not free model storage. The category and glossary files in each pack are unmodified organizer seeds.

## Licenses

| Component | License |
| --- | --- |
| IndicTrans2 distilled 200M (AI4Bharat) and the `hari31416` INT8 ONNX exports | MIT |
| onnxruntime-web, onnxruntime-common | MIT |
| @huggingface/tokenizers | Apache-2.0 |
| Expo packages, React, React DOM, React Native, React Native Web | MIT |
| TypeScript (build only) | Apache-2.0 |
| IndicTransToolkit and indic_nlp_library (processing logic reimplemented in `text.js`) | MIT upstream |

Model licenses are as stated in the model cards at the pinned revisions. MIT and Apache-2.0 require keeping copyright and license notices; a packaged release needs a third-party notices file, which this repository does not yet include.

Transitive dependencies (from the lockfiles) need review before redistribution:

- The `app` lockfile includes MPL-2.0 and CC-BY-4.0 packages, among permissive ones, mostly used by build tooling. A full audit has not been done.

## Limitations

- Performance misses all the stretch targets on desktop: 0.7-1.8 s median per short message, 3-8 s per passage, 571 MB of runtime model files, about 1.5 GB peak incremental memory with both directions loaded ([details](docs/BENCHMARKS.md)).
- The glossary rewrite can produce awkward or wrong wording (for example "solar string" becomes a doubled "solar" phrase in the T01 Malayalam output), and "125.4 kWh less than expected" lost its comparative meaning in that same output without any warning.
- No native-speaker evaluation. The only reference-based score is chrF on the 5 public passages, from a build before the latest fixes, where customized is below baseline in three of four directions ([Accuracy](docs/BENCHMARKS.md#accuracy)). Outputs can be wrong, including safety instructions. Review before use.
- Checks are heuristic. A passing check does not show the meaning is correct, and warnings can be false alarms.
- Domain context is a small set of regular-expression rewrites on English sources. It does nothing for Malayalam or Hindi sources, and there is no sewing domain.
- Glossaries are JSON files; the UI has no glossary editor or protected-term input.
- No one-click source-text fallback for flagged translations.
- No streaming output, no third regional language, no independent pack management.
- Mobile is untested (see above).

## Disclosure

**AI coding tools:** AI coding assistants (Anthropic Claude Code) were used to write code and documentation.

**Pre-existing third-party work:**

- IndicTrans2 models by AI4Bharat, and their INT8 ONNX exports by `hari31416` on Hugging Face.
- Pre/post-processing follows IndicTransToolkit (VarunGumma) and indic_nlp_library (anoopkunchukuttan).
- ONNX Runtime, Hugging Face tokenizers, Expo, React and React Native.
- Organizer starter kit: templates, customers, dictionaries, pack seeds and evaluation texts (fictional data), some copied into `app/src/data` and `packs/`.
