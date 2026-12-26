"""Offline speech recognition for Forma timelines."""
import sys, json, subprocess, os
import numpy as np
import torch
from transformers import AutoProcessor, AutoModelForSpeechSeq2Seq
torch.set_num_threads(3)
model_id=os.getenv("VIDEO_WHISPER_MODEL","openai/whisper-large-v3-turbo")
processor=AutoProcessor.from_pretrained(model_id,local_files_only=True)
model=AutoModelForSpeechSeq2Seq.from_pretrained(model_id,local_files_only=True,dtype=torch.float32).eval()
raw=subprocess.check_output(["ffmpeg","-v","error","-i",sys.argv[1],"-t","600","-ar","16000","-ac","1","-f","f32le","-"])
pcm=np.frombuffer(raw,dtype=np.float32)
rows=[]
with torch.inference_mode():
 for start in range(0,len(pcm),16000*30):
  part=pcm[start:start+16000*30]
  if np.max(np.abs(part))<0.003:continue
  inputs=processor(part,sampling_rate=16000,return_tensors="pt",return_attention_mask=True)
  out=model.generate(**inputs,task="transcribe",return_timestamps=True,max_new_tokens=440)
  record=processor.batch_decode(out,skip_special_tokens=True,output_offsets=True)[0]
  for segment in record.get("offsets",[]):
   a,b=segment["timestamp"]
   if b and b>a and segment["text"].strip():
    rows.append(dict(start=start/16000+a,end=start/16000+min(b,len(part)/16000),caption=segment["text"].strip()))
print(json.dumps(rows))
