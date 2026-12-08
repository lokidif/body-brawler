#!/usr/bin/env bash
# Concept art for the Body Brawler 2.5D storyboard (local ComfyUI, Z-Image Turbo + pixel-art LoRA)
cd "$(dirname "$0")"
PIX='loki\z-image\ZIMAGE_pixel-art\ZIMAGE_pixel-art.safetensors'
POR='loki\z-image\ZIMAGE_vixel-pixelportrait\ZIMAGE_vixel-pixelportrait.safetensors'

LOOK="highly detailed pixel art, 2.5D side-scrolling game screenshot, cinematic lighting, volumetric fog, glowing neon signs, bloom, soft depth of field on the far background, wet ground with colorful reflections, dark moody cyberpunk night, teal and orange and magenta light, no people, no text, no letters"
export LORA="$PIX" LORA_STR=0.7
for s in 101 102; do
python gen.py st_plaza_$s 1536 864 $s "$LOOK. Scene: an elevated concrete street platform in a vertical megacity, a huge old gnarled tree growing out of a planter on the left lit red by a neon billboard, a parked flying taxi with gull-wing door glowing yellow headlights, towering skyscrapers covered in vertical neon signs in the background, hanging cables, empty flat walkway across the bottom quarter"
python gen.py st_rooftop_$s 1536 864 $s "$LOOK. Scene: a small rooftop noodle bar terrace at night, wooden plank floor, potted plants and vines, red and white bar stools, a hanging clock display with glowing green digits, string lights, the city skyline far below with flying cars as light streaks, empty flat wooden floor across the bottom quarter"
python gen.py st_market_$s 1536 864 $s "$LOOK. Scene: a crowded underground night market street under an elevated monorail track, food stalls with steam and paper lanterns, holographic advertisement screens, heavy rain, puddles, vending machines, empty flat wet asphalt across the bottom quarter"
done

SHEET="pixel art character sprite sheet, detailed 32-bit pixel art for a fighting game, the exact same character shown 6 times in a row, full body side view facing right. Character:"
POSES="Poses left to right: 1 fighting stance with fists up, 2 walking step, 3 crouching low, 4 straight punch with arm fully extended forward, 5 high kick with leg extended forward, 6 special attack pose with glowing energy around the hands. flat solid bright green background, crisp pixels, no text, evenly spaced"
NOVA="a slim female netrunner hacker with an asymmetrical platinum-white bob haircut with cyan tips, glowing cyan cybernetic eyes, black high-collar bodysuit with glowing cyan circuit lines, cables plugged into the back of her neck, fingerless gloves, a small cyberdeck on her wrist."
RIX="a lean young man with a messy dark undercut, an oversized orange bomber jacket with reflective silver stripes, one chrome cybernetic arm, black tank top, dark cargo pants, chunky high-top sneakers."
HOLLIS="a rugged scruffy man with shoulder-length dark messy hair and stubble, a worn sleeveless brown leather vest over a dirty grey shirt, red bandana around the neck, motorbike goggles on his head, fingerless gloves, a compound crossbow on his back with glowing orange bolts."
LUXE="a glamorous female pop star cyborg with a full mirror-chrome body and sculpted chrome face, glowing magenta visor eyes, sleek black asymmetric couture outfit with a tall high collar and a long flowing cape, chrome platform heels, a holographic microphone on a headset."
export LORA="$PIX" LORA_STR=0.9
for s in 201 202; do
python gen.py ch_nova_$s 1664 576 $s "$SHEET $NOVA $POSES"
python gen.py ch_rix_$s 1664 576 $s "$SHEET $RIX $POSES"
python gen.py ch_hollis_$s 1664 576 $s "$SHEET $HOLLIS $POSES"
python gen.py ch_luxe_$s 1664 576 $s "$SHEET $LUXE $POSES"
done

PORT="pixel art portrait, head and shoulders, three-quarter view, dramatic neon rim light, dark background with soft bokeh city lights, fighting game character select portrait, no text. Character:"
export LORA="$POR" LORA_STR=0.85
python gen.py pt_nova 768 768 301 "$PORT $NOVA"
python gen.py pt_rix 768 768 302 "$PORT $RIX"
python gen.py pt_hollis 768 768 303 "$PORT $HOLLIS"
python gen.py pt_luxe 768 768 304 "$PORT $LUXE"

export LORA="$PIX" LORA_STR=0.9
python gen.py pr_car 1024 512 401 "detailed pixel art sprite, side view of a sleek futuristic flying car hovering, glowing cyan underglow and red tail lights, no wheels, facing right, flat solid bright green background, crisp pixels, no text"
python gen.py pr_drone 768 512 402 "detailed pixel art sprite, side view of a small police surveillance drone with a red and blue light and a searchlight, facing right, flat solid bright green background, crisp pixels, no text"
echo ALL_DONE
