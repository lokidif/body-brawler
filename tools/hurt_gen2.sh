#!/usr/bin/env bash
cd "$(dirname "$0")"
export LORA='loki\z-image\ZIMAGE_pixel-art\ZIMAGE_pixel-art.safetensors' LORA_STR=0.9
GREEN="flat solid bright green background"
SHEET="pixel art character sprite sheet, detailed 32-bit pixel art for a fighting game, the exact same character shown 4 times in a row with lots of space between them, full body side view, the character faces right, normal realistic body proportions, fully clothed. Character:"
POSES="Poses left to right: 1 reeling backward from a hard hit to the face, head snapped back, arms flung out, 2 knocked through the air flying backward to the left, body almost horizontal and arched, legs trailing, 3 lying flat on the back on the ground, 4 getting back up on one knee with one hand on the ground. $GREEN, crisp pixels, no text, evenly spaced"
NOVA="a young woman netrunner hacker with an average build, a loose oversized black techwear hoodie jacket with a high funnel collar zipped all the way up to the chin so no skin shows below the neck, baggy dark cargo trousers, sturdy boots, an asymmetrical platinum-white bob haircut with cyan tips, glowing cyan cybernetic eyes, fingerless gloves, a small cyberdeck on her wrist."
for s in 803 811 812 813; do
python gen.py hurt2_nova_$s 1920 576 $s "$SHEET $NOVA $POSES"
done
echo ALL_DONE
