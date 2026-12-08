#!/usr/bin/env bash
# Zoombrawl round 5: four new fighters, full pose sheets (same poses as the first four) and select portraits.
#   KRUEMEL  a junk robot bolted together from old robot vacuums
#   OMA WOK  a tiny old street cook with two robot arms and an iron wok
#   KANAL-9  an office worker whose head is an old CRT television
#   REGENT   a proud, arrogant corporate heir and elite fighter with golden energy
cd "$(dirname "$0")"
eval "$(sed -n '/^export LORA/p;/^GREEN=/p;/^SHEET=/p;/^STANCE=/p;/^END=/p;/^A=/p;/^B=/p;/^C=/p;/^D=/p;/^E=/p;/^F=/p' fighters_gen.sh)"
eval "$(sed -n '/^G=/p;/^H=/p' fighters_gen2.sh)"
eval "$(sed -n '/^J=/p;/^K=/p' fighters_gen4.sh)"

OMA="a tiny wiry old grandmother street-food cook, grey hair in a tight bun pierced by two chopsticks, round dark cyber goggles, a long stained white apron over a padded dark blue quilted jacket, baggy black trousers, cloth slippers, two extra chrome robot arms mounted on a harness on her back, one robot hand holds a big black iron wok, the other a steel ladle."
KANAL="a lanky office worker in a crumpled grey business suit, white shirt, loose red tie, black leather shoes, whose whole head is an old boxy beige CRT television set with a bent rabbit-ear antenna on top, the screen shows a simple glowing green pixel face, a thick cable hangs from the back of the television down his back."
REGENT="a proud arrogant young elite warrior, heir of a megacorporation, tall and athletic, tall swept-back platinum silver hair standing up in a stiff crest, sharp eyebrows, a cold sneer, a sleek glossy crimson and black armored bodysuit with a high collar and gold trim, segmented armor plates on the shoulders and shins, glowing golden energy lines along his forearms, black gauntlets with gold knuckles, black boots."

# KRUEMEL's first prompt gave a plain grey robot; the vacuums only show with the second one (seeds 131x)
KRUEMEL="a scrappy human-sized junk robot whose whole body is clearly built from old round robot vacuum cleaners: its chunky torso is a wobbly stack of five flat round robot vacuum discs in mismatched colors, white, black, silver and faded teal, each disc with a black rubber bumper ring, a small round power button and scuffed stickers; its head is one white robot vacuum disc standing upright on its edge with a big glowing cyan ring light as its single eye; small spinning side brushes as shoulders, arms and legs made of ribbed grey vacuum hoses and telescopic vacuum tubes, little rubber wheels as feet, a bent radio antenna, duct tape and zip ties, a robot, no clothes."
run() { [ -f raw/$1.png ] || python gen.py "$@"; }    # finished sheets are kept when the script runs again
for s in 1301 1302; do
  for c in OMA KANAL REGENT; do
    n=$(echo $c | tr A-Z a-z)
    for k in A B C D E F G H J K; do run f5_${n}_${k}_$s 1920 576 $s "$SHEET ${!c} ${!k}"; done
  done
done
for s in 1311; do for k in A B C D E F G H J K; do run f5b_kruemel_${k}_$s 1920 576 $s "$SHEET $KRUEMEL ${!k}"; done; done   # a second seed (1312) only if poses are missing
export LORA='loki\z-image\ZIMAGE_vixel-pixelportrait\ZIMAGE_vixel-pixelportrait.safetensors' LORA_STR=0.85
PORT="pixel art portrait, head and shoulders, three-quarter view, dramatic neon rim light, dark background with soft bokeh city lights, fighting game character select portrait, fully clothed, no text. Character:"
for s in 1321; do
  for c in KRUEMEL OMA KANAL REGENT; do n=$(echo $c | tr A-Z a-z); run pt5_${n}_$s 768 768 $s "$PORT ${!c}"; done
done
echo ALL_DONE
