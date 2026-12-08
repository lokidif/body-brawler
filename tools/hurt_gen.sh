#!/usr/bin/env bash
# Zoombrawl: hit / knockback / knockdown / get-up poses for the thrown fighters
cd "$(dirname "$0")"
export LORA='loki\z-image\ZIMAGE_pixel-art\ZIMAGE_pixel-art.safetensors' LORA_STR=0.9
GREEN="flat solid bright green background"
SHEET="pixel art character sprite sheet, detailed 32-bit pixel art for a fighting game, the exact same character shown 4 times in a row with lots of space between them, full body side view, the character faces right, normal realistic body proportions, fully clothed. Character:"
POSES="Poses left to right: 1 reeling backward from a hard hit to the face, head snapped back, arms flung out, 2 knocked through the air flying backward to the left, body almost horizontal and arched, legs trailing, 3 lying flat on the back on the ground, 4 getting back up on one knee with one hand on the ground. $GREEN, crisp pixels, no text, evenly spaced"
NOVA="a young woman netrunner hacker with an average build, a loose black techwear hooded jacket zipped up to the neck, baggy dark cargo trousers, sturdy boots, an asymmetrical platinum-white bob haircut with cyan tips, glowing cyan cybernetic eyes, cables plugged into the back of her neck, fingerless gloves, a small cyberdeck on her wrist."
HOLLIS="a rugged scruffy man with shoulder-length dark messy hair and stubble, a worn sleeveless brown leather vest over a dirty grey shirt, red bandana around the neck, motorbike goggles on his head, fingerless gloves, a compound crossbow on his back with glowing orange bolts."
for s in 801 802 803; do
python gen.py hurt_nova_$s 1920 576 $s "$SHEET $NOVA $POSES"
python gen.py hurt_hollis_$s 1920 576 $s "$SHEET $HOLLIS $POSES"
done
echo ALL_DONE
