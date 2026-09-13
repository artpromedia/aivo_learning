"""
LoRA SFT routine. Fine-tunes a per-student adapter on a small open base model from the chat-format
dataset emitted by the AIVO web app (`exportLoraDataset`). Saves the ADAPTER WEIGHTS ONLY (a few MB)
so the serving layer can hot-load many students' adapters against one in-memory base model.

Heavy ML imports are inside `run_training` so the module is importable (and the HTTP service starts)
without torch present — handy for inspection and for running the API in a CPU container during dev.

Hyperparameters are env-tunable; defaults are sane for a 1-3B base on a single 20 GB GPU.
"""

from __future__ import annotations

import logging
import os

log = logging.getLogger("aivo.lora.train")

LORA_R = int(os.environ.get("LORA_R", "16"))
LORA_ALPHA = int(os.environ.get("LORA_ALPHA", "32"))
LORA_DROPOUT = float(os.environ.get("LORA_DROPOUT", "0.05"))
EPOCHS = float(os.environ.get("LORA_EPOCHS", "3"))
LR = float(os.environ.get("LORA_LR", "2e-4"))
BATCH = int(os.environ.get("LORA_BATCH", "1"))
GRAD_ACCUM = int(os.environ.get("LORA_GRAD_ACCUM", "8"))
MAX_LEN = int(os.environ.get("LORA_MAX_LEN", "1024"))
# Comma-separated; defaults cover Llama/Mistral/Phi attention+MLP projections.
TARGET_MODULES = os.environ.get(
    "LORA_TARGET_MODULES", "q_proj,k_proj,v_proj,o_proj,gate_proj,up_proj,down_proj"
).split(",")


def run_training(dataset_path: str, base_model: str, output_dir: str) -> int:
    """Train a LoRA adapter and save it to ``output_dir``. Returns the number of examples used."""
    import torch
    from datasets import load_dataset
    from peft import LoraConfig, get_peft_model
    from transformers import (
        AutoModelForCausalLM,
        AutoTokenizer,
        DataCollatorForLanguageModeling,
        Trainer,
        TrainingArguments,
    )

    os.makedirs(output_dir, exist_ok=True)
    tokenizer = AutoTokenizer.from_pretrained(base_model, use_fast=True)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    def render(example: dict) -> dict:
        """Render chat messages to a single training string via the model's chat template."""
        messages = example["messages"]
        text = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=False)
        return {"text": text}

    ds = load_dataset("json", data_files=dataset_path, split="train")
    n = len(ds)
    ds = ds.map(render, remove_columns=[c for c in ds.column_names if c != "text"])

    def tokenize(batch: dict) -> dict:
        out = tokenizer(batch["text"], truncation=True, max_length=MAX_LEN, padding=False)
        return out

    ds = ds.map(tokenize, batched=True, remove_columns=["text"])

    dtype = torch.bfloat16 if torch.cuda.is_available() else torch.float32
    model = AutoModelForCausalLM.from_pretrained(base_model, torch_dtype=dtype, device_map="auto")
    model.enable_input_require_grads()

    lora = LoraConfig(
        r=LORA_R,
        lora_alpha=LORA_ALPHA,
        lora_dropout=LORA_DROPOUT,
        bias="none",
        task_type="CAUSAL_LM",
        target_modules=TARGET_MODULES,
    )
    model = get_peft_model(model, lora)
    model.print_trainable_parameters()

    args = TrainingArguments(
        output_dir=os.path.join(output_dir, "_run"),
        num_train_epochs=EPOCHS,
        per_device_train_batch_size=BATCH,
        gradient_accumulation_steps=GRAD_ACCUM,
        learning_rate=LR,
        bf16=torch.cuda.is_available(),
        logging_steps=10,
        save_strategy="no",
        report_to=[],
    )
    collator = DataCollatorForLanguageModeling(tokenizer=tokenizer, mlm=False)
    trainer = Trainer(model=model, args=args, train_dataset=ds, data_collator=collator)
    trainer.train()

    # Save adapter weights only (PEFT) — small, hot-loadable by LoRAX/vLLM. Plus tokenizer for serving.
    model.save_pretrained(output_dir)
    tokenizer.save_pretrained(output_dir)
    log.info("saved adapter to %s (examples=%d)", output_dir, n)
    return n
