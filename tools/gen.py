"""Generate images via local ComfyUI (Z-Image Turbo + pixel-art LoRA).
Usage: python gen.py <name> <width> <height> <seed> "<prompt>"
Writes tools/raw/<name>.png
"""
import json, sys, time, urllib.request, os, random

URL = "http://127.0.0.1:8188"
name, w, h, seed, prompt = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
lora = os.environ.get("LORA", "loki\\z-image\\ZIMAGE_pixel-art\\ZIMAGE_pixel-art.safetensors")
lora_str = float(os.environ.get("LORA_STR", "0.9"))

wf = {
  "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "z_image_turbo_bf16.safetensors", "weight_dtype": "default"}},
  "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_4b.safetensors", "type": "lumina2"}},
  "3": {"class_type": "VAELoader", "inputs": {"vae_name": "ae.safetensors"}},
  "4": {"class_type": "LoraLoaderModelOnly", "inputs": {"model": ["1", 0], "lora_name": lora, "strength_model": lora_str}},
  "5": {"class_type": "ModelSamplingAuraFlow", "inputs": {"model": ["4", 0], "shift": 3.0}},
  "6": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["2", 0], "text": prompt}},
  "7": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["2", 0], "text": ""}},
  "8": {"class_type": "EmptySD3LatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
  "9": {"class_type": "KSampler", "inputs": {"model": ["5", 0], "positive": ["6", 0], "negative": ["7", 0], "latent_image": ["8", 0],
        "seed": seed, "steps": 9, "cfg": 1.0, "sampler_name": "euler", "scheduler": "simple", "denoise": 1.0}},
  "10": {"class_type": "VAEDecode", "inputs": {"samples": ["9", 0], "vae": ["3", 0]}},
  "11": {"class_type": "SaveImage", "inputs": {"images": ["10", 0], "filename_prefix": "bodybrawler_" + name}},
}
req = urllib.request.Request(URL + "/prompt", data=json.dumps({"prompt": wf}).encode(), headers={"Content-Type": "application/json"})
pid = json.load(urllib.request.urlopen(req))["prompt_id"]
while True:
    hist = json.load(urllib.request.urlopen(f"{URL}/history/{pid}"))
    if pid in hist:
        st = hist[pid].get("status", {})
        if st.get("status_str") == "error":
            print(json.dumps(st, indent=1)); sys.exit(1)
        imgs = hist[pid]["outputs"]["11"]["images"]
        break
    time.sleep(1)
im = imgs[0]
data = urllib.request.urlopen(f"{URL}/view?filename={im['filename']}&subfolder={im['subfolder']}&type=output").read()
os.makedirs(os.path.join(os.path.dirname(__file__), "raw"), exist_ok=True)
out = os.path.join(os.path.dirname(__file__), "raw", name + ".png")
open(out, "wb").write(data)
print(out)
