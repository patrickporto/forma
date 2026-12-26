"""Offline multilingual sentence encoder. Each line is one batch."""
import json
import sys
from pathlib import Path
import os

import torch
from transformers import AutoModel, AutoTokenizer

torch.set_num_threads(3)
name = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
cache = Path(os.getenv("HF_HUB_CACHE", Path.home() / ".cache/huggingface/hub"))
snapshots = cache / ("models--" + name.replace("/", "--")) / "snapshots"
name = next((p for p in sorted(snapshots.glob("*")) if (p / "model.safetensors").is_file()), name)
tokenizer = AutoTokenizer.from_pretrained(name, local_files_only=True)
model = AutoModel.from_pretrained(name, local_files_only=True, use_safetensors=True).eval()

@torch.inference_mode()
def encode(batch):
    # Keep the model's 128-token training window, including for long passages.
    inputs = tokenizer(batch, padding=True, truncation=True, max_length=128,
                       return_overflowing_tokens=True, return_tensors="pt")
    mapping = inputs.pop("overflow_to_sample_mapping")
    states = model(**inputs).last_hidden_state
    mask = inputs["attention_mask"].unsqueeze(-1)
    totals = torch.zeros(len(batch), states.size(-1)).index_add_(0, mapping, (states * mask).sum(1))
    return torch.nn.functional.normalize(totals).tolist()

for line in sys.stdin:
    try:
        print(json.dumps(encode(json.loads(line)), allow_nan=False), flush=True)
    except Exception:
        print("null", flush=True)
