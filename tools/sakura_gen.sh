#!/usr/bin/env bash
# Zoombrawl Sakura stage: a cyberpunk shrine garden at night, cherry trees shedding petals instead of rain
cd "$(dirname "$0")"
PIX='loki\z-image\ZIMAGE_pixel-art\ZIMAGE_pixel-art.safetensors'
GREEN="flat solid bright green background"
LOOK="highly detailed pixel art, cyberpunk night, cherry blossom petals drifting in the air, moody, dark with bright light, no people, no text, no letters"
PROP="detailed pixel art game asset for a side-scrolling game, one single object, straight side view, centered, the whole object fully visible with empty space around it, standing on nothing, moody cyberpunk night lighting with pink and teal neon, $GREEN, crisp pixels, no text, no people. Object:"
GROUND="seamless tileable texture, straight top-down view from above, pixel art, flat even lighting, no objects, no text. Surface:"

export LORA="$PIX" LORA_STR=0.7
python gen.py sg_far_sakura 2304 864 1004 "$LOOK. Very wide panorama of a distant megacity at night seen across a dark valley, tall towers with tiny lit windows and thin pink and teal neon, a huge pale moon low behind thin clouds, hills with glowing pink cherry blossom trees, soft pink haze, soft low contrast, nothing in the foreground"
python gen.py sg_mid_sakura 1536 864 1014 "$LOOK. Two clusters of buildings: old japanese temple roofs with curved dark tiles next to narrow neon-lit cyberpunk towers, glowing pink cherry blossom trees and red paper lanterns between them, standing only at the far left edge and the far right edge of the image. The whole middle of the image and the sky above is $GREEN"
python gen.py sg_gr_sakura 1024 1024 1024 "$GROUND dark wet stone paving slabs with thin seams, many scattered pink cherry blossom petals and small puddles reflecting faint pink neon"

export LORA_STR=0.9
python gen.py sp_sak_tree 1280 1280 1401 "$PROP a huge ancient cherry blossom tree in full bloom with a thick dark twisted trunk and wide spreading branches, big airy clusters of glowing pale pink blossoms with gaps of empty space between the clusters, growing from a low round stone planter"
python gen.py sp_sak_tree2 1024 1280 1402 "$PROP a slender cherry blossom tree in full bloom with a dark curved trunk and loose clusters of pale pink blossoms with gaps between them, growing from a small square stone planter"
python gen.py sp_sak_rail 2048 512 1406 "$PROP a long straight low dark stone wall with a red lacquered wooden railing on top running across the full width of the image, thin posts at regular intervals, small glowing paper lanterns on some posts"
python gen.py sp_sak_lantern 768 1024 1403 "$PROP a tall japanese stone lantern with a warm glowing light inside, moss on the old stone, a thin pink neon ring around its top"
python gen.py sp_sak_torii 1280 1024 1404 "$PROP a large red torii gate outlined with glowing pink and cyan neon tubes, cables and paper charms hanging from the top beam"
python gen.py sp_sak_kiosk 1280 1024 1405 "$PROP a small wooden street shrine kiosk with a little curved tiled roof, rows of white paper charms and wooden prayer plaques, a glowing pink neon sign on the roof and a red lantern"
