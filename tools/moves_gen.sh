#!/usr/bin/env bash
# Zoombrawl game: block / jump / kick / victory poses, same look as the hurt sheets
cd "$(dirname "$0")"
export LORA='loki\z-image\ZIMAGE_pixel-art\ZIMAGE_pixel-art.safetensors' LORA_STR=0.9
GREEN="flat solid bright green background"
SHEET="pixel art character sprite sheet, detailed 32-bit pixel art for a fighting game, the exact same character shown 4 times in a row with lots of space between them, full body side view, the character faces right, normal realistic body proportions, fully clothed. Character:"
POSES="Poses left to right: 1 blocking, guarding the face with both forearms raised up in front, knees slightly bent, 2 jumping high in the air with both knees tucked up, 3 a high front kick with one leg extended straight forward at chest height, 4 victory pose standing tall with one fist raised high above the head. $GREEN, crisp pixels, no text, evenly spaced"
NOVA="a young woman netrunner hacker with an average build, a loose oversized black techwear hoodie jacket with a high funnel collar zipped all the way up to the chin so no skin shows below the neck, baggy dark cargo trousers, sturdy boots, an asymmetrical platinum-white bob haircut with cyan tips, glowing cyan cybernetic eyes, fingerless gloves, a small cyberdeck on her wrist."
HOLLIS="a rugged scruffy man with shoulder-length dark messy hair and stubble, a worn sleeveless brown leather vest over a dirty grey shirt, red bandana around the neck, motorbike goggles on his head, fingerless gloves, a compound crossbow on his back with glowing orange bolts."
for s in 901 902 903; do
python gen.py moves_nova_$s 1920 576 $s "$SHEET $NOVA $POSES"
python gen.py moves_hollis_$s 1920 576 $s "$SHEET $HOLLIS $POSES"
done
echo ALL_DONE
