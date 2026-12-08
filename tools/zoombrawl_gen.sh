#!/usr/bin/env bash
# Zoombrawl storyboard v2: stage layers, destructible props, redesigned Nova + Luxe
cd "$(dirname "$0")"
PIX='loki\z-image\ZIMAGE_pixel-art\ZIMAGE_pixel-art.safetensors'
POR='loki\z-image\ZIMAGE_vixel-pixelportrait\ZIMAGE_vixel-pixelportrait.safetensors'
LOOK="highly detailed pixel art, cyberpunk night, glowing neon, teal and orange and magenta light, moody, no people, no text, no letters"
GREEN="flat solid bright green background"

export LORA="$PIX" LORA_STR=0.7
for s in 501 502; do
python gen.py ly_far_$s 1536 864 $s "$LOOK. A distant megacity skyline far away in thick fog, tall tower silhouettes with tiny lit windows and faint vertical neon signs, hazy teal and purple night sky, soft low contrast, nothing in the foreground"
python gen.py ly_mid_$s 1536 864 $s "$LOOK. Two clusters of tall cyberpunk skyscrapers standing only at the far left edge and the far right edge of the image, covered in glowing vertical neon signs, balconies, pipes and cables. The whole middle of the image between the two clusters and the sky above is $GREEN. No ground"
python gen.py ly_floor_$s 1536 864 $s "$LOOK. Side view of an elevated concrete walkway platform spanning the full width across the bottom third with a metal railing, a huge gnarled old tree growing from a round planter on the far left lit red by a neon billboard, a small noodle stall with a steaming vent on the far right. Everything above and behind the walkway is $GREEN"
done
python gen.py ly_front_601 1536 864 601 "pixel art, foreground silhouettes for a side-scrolling game: a few dark sagging power cables across the very top edge, dark leafy plant silhouettes only in the bottom left corner and the bottom right corner, very dark with faint teal rim light. Everything else is $GREEN, no text"

export LORA_STR=0.9
python gen.py pp_cabinet 1536 512 611 "detailed pixel art sprite sheet, the same object shown 3 times in a row, side view, evenly spaced: a grey metal electrical cabinet with yellow warning stripes and small blinking lights. 1 intact, 2 dented with sparks flying, 3 destroyed with the door torn off and exposed glowing wires. $GREEN, crisp pixels, no text"
python gen.py pp_crates 1536 512 612 "detailed pixel art sprite sheet, the same object shown 3 times in a row, side view, evenly spaced: a stack of two orange plastic shipping crates with glowing labels. 1 intact, 2 cracked, 3 smashed into broken pieces on the floor. $GREEN, crisp pixels, no text"

SHEET="pixel art character sprite sheet, detailed 32-bit pixel art for a fighting game, the exact same character shown 6 times in a row, full body side view facing right, normal realistic body proportions, fully clothed, modest practical outfit. Character:"
POSES="Poses left to right: 1 fighting stance with fists up, 2 walking step, 3 crouching low, 4 straight punch with arm fully extended forward, 5 high kick with leg extended forward, 6 special attack pose with glowing energy around the hands. $GREEN, crisp pixels, no text, evenly spaced"
NOVA="a young woman netrunner hacker with an average build, a loose black techwear hooded jacket zipped up to the neck, baggy dark cargo trousers, sturdy boots, an asymmetrical platinum-white bob haircut with cyan tips, glowing cyan cybernetic eyes, cables plugged into the back of her neck, fingerless gloves, a small cyberdeck on her wrist."
LUXE="a cyborg pop star woman with a mirror-chrome face and chrome hands, glowing magenta visor eyes, an oversized structured black couture coat closed up to a tall stand-up collar, wide-leg trousers, chunky platform boots, a holographic headset microphone, avant-garde fashion, fully covered."
for s in 701 702 703; do
python gen.py ch2_nova_$s 1664 576 $s "$SHEET $NOVA $POSES"
python gen.py ch2_luxe_$s 1664 576 $s "$SHEET $LUXE $POSES"
done
export LORA="$POR" LORA_STR=0.85
PORT="pixel art portrait, head and shoulders, three-quarter view, dramatic neon rim light, dark background with soft bokeh city lights, fighting game character select portrait, fully clothed, no text. Character:"
python gen.py pt2_nova 768 768 721 "$PORT $NOVA"
python gen.py pt2_luxe 768 768 722 "$PORT $LUXE"
echo ALL_DONE
