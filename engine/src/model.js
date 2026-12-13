// Model adapter. Inject the ONNX runtime (onnxruntime-web or onnxruntime-react-native) and a file reader.
const MAX_NEW = 256;

export async function loadModel({ ort, Tokenizer, readFile }) {
  const json = async (n) => JSON.parse(new TextDecoder().decode(await readFile(n)));
  const meta = await json('tokenizer_meta.json');
  const src = new Tokenizer(await json('tokenizer_src.json'), {});
  const tgt = new Tokenizer(await json('tokenizer_tgt.json'), {});
  const session = async (name, dataName, data) => ort.InferenceSession.create(await readFile(name), {
    executionProviders: ['wasm'], externalData: [{ path: dataName, data }],
  });
  const enc = await session('encoder_model.onnx', 'encoder_model.onnx.data', await readFile('encoder_model.onnx.data'));
  let shared = await readFile('decoder_shared.onnx.data');
  const dec = await session('decoder_model.onnx', 'decoder_shared.onnx.data', shared);
  const past = await session('decoder_with_past_model.onnx', 'decoder_shared.onnx.data', shared);
  shared = null;

  const int64 = (a) => new ort.Tensor('int64', BigInt64Array.from(a, (x) => BigInt(x)), [1, a.length]);

  async function generate(prompt) {
    let ids = src.encode(prompt).ids.map((i) => (i < meta.src_dict_size ? i : meta.unk_id));
    if (ids[ids.length - 1] !== 2) ids.push(2);
    if (ids.length > 256) ids = [...ids.slice(0, 255), 2];
    const mask = int64(ids.map(() => 1));
    const { last_hidden_state } = await enc.run({ input_ids: int64(ids), attention_mask: mask });
    const cache = {};
    const out = [];
    let next = 2;
    let truncated = true;
    for (let step = 0; step < MAX_NEW; step++) {
      const feeds = { input_ids: int64([next]), encoder_attention_mask: mask };
      const s = step === 0 ? dec : past;
      if (step === 0) feeds.encoder_hidden_states = last_hidden_state;
      else for (const n of past.inputNames) if (n.startsWith('past_key_values.')) feeds[n] = cache[n];
      if (!s.inputNames.includes('encoder_attention_mask')) delete feeds.encoder_attention_mask;
      const res = await s.run(feeds);
      const logits = res.logits.data;
      const vocab = res.logits.dims[2];
      const offset = logits.length - vocab;
      next = 0;
      for (let i = 1; i < vocab; i++) if (logits[offset + i] > logits[offset + next]) next = i;
      for (const n of s.outputNames) {
        if (!n.startsWith('present.')) continue;
        const key = n.replace('present.', 'past_key_values.');
        cache[key]?.dispose?.();
        cache[key] = res[n];
      }
      res.logits.dispose?.();
      if (next === 2) { truncated = false; break; }
      out.push(next);
    }
    for (const t of Object.values(cache)) t.dispose?.();
    last_hidden_state.dispose?.();
    const text = tgt.decode(out.map((i) => (i < meta.tgt_dict_size ? i : meta.unk_id)), { skip_special_tokens: true });
    return { text, inputTokens: ids.length, outputTokens: out.length, truncated };
  }

  return {
    generate,
    tokenize: (p) => src.encode(p),
    release: async () => { for (const s of [enc, dec, past]) await s.release(); },
  };
}
