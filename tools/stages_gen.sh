#!/usr/bin/env bash
# Zoombrawl side-scrolling stages: wide far panoramas, mid building clusters, tileable ground, single props on green
cd "$(dirname "$0")"
PIX='loki\z-image\ZIMAGE_pixel-art\ZIMAGE_pixel-art.safetensors'
GREEN="flat solid bright green background"
LOOK="highly detailed pixel art, cyberpunk night, rain, moody, no people, no text, no letters"
PROP="detailed pixel art game asset for a side-scrolling game, one single object, straight side view, centered, the whole object fully visible with empty space around it, standing on nothing, cyberpunk night lighting, $GREEN, crisp pixels, no text, no people. Object:"
GROUND="seamless tileable texture, straight top-down view from above, pixel art, flat even lighting, no objects, no text. Surface:"

export LORA="$PIX" LORA_STR=0.7
# far panoramas (stay unkeyed, get blurred)
python gen.py sg_far_plaza 2304 864 1001 "$LOOK. Very wide panorama of a distant megacity skyline far away in thick fog, many tall tower silhouettes with tiny lit windows and faint vertical neon signs, hazy teal and purple night sky, soft low contrast, nothing in the foreground"
python gen.py sg_far_roof 2304 864 1002 "$LOOK. Very wide panorama looking across the rooftops of a huge megacity at night, endless distant towers with glowing windows, red aircraft warning lights, giant faint holographic billboards, orange and magenta haze, soft low contrast, nothing in the foreground"
python gen.py sg_far_market 2304 864 1003 "$LOOK. Very wide panorama of dense distant city blocks at night, stacked apartment towers covered in small glowing signs, an elevated monorail track crossing in the distance, warm red and magenta haze, soft low contrast, nothing in the foreground"
# mid building clusters (keyed)
python gen.py sg_mid_roof 1536 864 1011 "$LOOK. Two clusters of nearby rooftops with water tanks, antennas, satellite dishes and big glowing billboards, standing only at the far left edge and the far right edge of the image. The whole middle of the image and the sky above is $GREEN"
python gen.py sg_mid_market 1536 864 1012 "$LOOK. Two clusters of tall run-down apartment blocks covered in glowing shop signs, air conditioners and laundry lines, standing only at the far left edge and the far right edge of the image. The whole middle of the image and the sky above is $GREEN"
# grounds (top-down, mirrored-tiled in the engine)
python gen.py sg_gr_plaza 1024 1024 1021 "$GROUND dark wet concrete pavement slabs with thin seams and shallow rain puddles reflecting faint pink and teal neon"
python gen.py sg_gr_roof 1024 1024 1022 "$GROUND dark wet tar roof surface with gravel patches, metal access hatches and rain puddles reflecting faint orange light"
python gen.py sg_gr_market 1024 1024 1023 "$GROUND dark wet asphalt street with worn cobblestone patches, faded painted lines and rain puddles reflecting faint red and magenta neon"

export LORA_STR=0.9
# props: plaza
python gen.py sp_plaza_tree 1024 1280 1101 "$PROP a large old gnarled tree with dense red and dark leaves growing from a round concrete planter, lit red from one side by neon"
python gen.py sp_plaza_stall 1280 1024 1102 "$PROP a cyberpunk street noodle stall with a counter, three bar stools, a hanging red lantern, a glowing menu board on top and steaming pots"
python gen.py sp_plaza_vending 768 1024 1103 "$PROP a tall glowing drink vending machine with rows of colorful cans behind glass, slightly dented"
python gen.py sp_plaza_lamp 768 1280 1104 "$PROP a tall dark metal street lamp post with a warm light at the top and a vertical glowing pink neon sign attached to the pole"
python gen.py sp_plaza_bench 1024 768 1105 "$PROP a dark metal park bench with a small trash bin next to it"
python gen.py sp_plaza_rail 2048 512 1106 "$PROP a long straight dark gunmetal walkway railing running across the full width of the image, thin posts at regular intervals, one top handrail and two lower bars, tiny warm orange lights on the posts"
# props: rooftop
python gen.py sp_roof_bar 1280 1024 1201 "$PROP a small rooftop noodle bar counter under a striped awning, a glowing sign on top, string lights, steaming pots, bar stools"
python gen.py sp_roof_tank 1024 1280 1202 "$PROP a round rusty rooftop water tank standing on a metal frame with a ladder"
python gen.py sp_roof_ac 1024 1024 1203 "$PROP a stack of two big rooftop air conditioning units with fans and pipes, small blinking lights"
python gen.py sp_roof_dish 768 1280 1204 "$PROP a tall rooftop antenna mast with a satellite dish and a red warning light on top, cables hanging down"
python gen.py sp_roof_shed 1024 1024 1205 "$PROP a small concrete rooftop stairwell hut with a metal door, a glowing exit sign and pipes"
python gen.py sp_roof_rail 2048 512 1206 "$PROP a long low stained concrete rooftop parapet wall running across the full width of the image, with pipes, cables and small warning lights on top"
# props: market
python gen.py sp_mkt_food 1280 1024 1301 "$PROP a night market food stall with a red canvas roof, hanging paper lanterns, a grill with smoke, glowing price signs"
python gen.py sp_mkt_tech 1280 1024 1302 "$PROP a night market electronics stall with a blue tarp roof, shelves of old screens, cables and glowing gadgets"
python gen.py sp_mkt_pillar 768 1536 1303 "$PROP a massive concrete monorail support pillar with posters, graffiti and a glowing warning stripe"
python gen.py sp_mkt_lanterns 768 1280 1304 "$PROP a wooden pole with a string of red paper lanterns and a small glowing hanging sign"
python gen.py sp_mkt_barrels 1024 768 1305 "$PROP a few stacked metal barrels and wooden crates with a tarp"
python gen.py sp_mkt_rail 2048 768 1306 "$PROP a long row of closed shop fronts with metal roller shutters, graffiti and small glowing signs, running across the full width of the image"
echo ALL_DONE
