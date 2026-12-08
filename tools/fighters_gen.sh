#!/usr/bin/env bash
# Zoombrawl round 2: props seen straight from the side, the dragon hologram, and full pose sheets for all four fighters.
# Every sheet starts with the same guard stance so moves_prep.py can scale all sheets of a fighter alike.
cd "$(dirname "$0")"
export LORA='loki\z-image\ZIMAGE_pixel-art\ZIMAGE_pixel-art.safetensors' LORA_STR=0.9
GREEN="flat solid bright green background"
OBJ="pixel art game prop, detailed 32-bit pixel art, cyberpunk night city, seen exactly from the side at eye level, flat orthographic side view, no top surface visible, no perspective, standing on the ground, $GREEN, crisp pixels, no text, lots of space around"

for s in 1101 1102; do
python gen.py pp2_crate_$s 1024 768 $s "$OBJ. Two objects side by side: a single sturdy rugged plastic cargo crate with dark grey and safety orange panels, yellow black hazard stripes, a small glowing cyan label, wider than tall."
python gen.py pp2_cab_$s 1280 768 $s "$OBJ. Two objects side by side, the exact same object twice. Left: a compact cyberpunk electrical junction box on a short metal post, dark gunmetal casing, small glowing cyan and orange indicator lights, yellow black hazard stripes, thick black cables running into the ground, door closed. Right: the exact same junction box badly damaged, its door blown open and hanging, exposed glowing orange wires, scorched dents."
python gen.py pp2_vend_$s 1280 896 $s "$OBJ. Two objects side by side, the exact same object twice. Left: a cyberpunk drink vending machine, solid opaque dark metal body, a bright glowing front window with neat rows of colorful drink cans, magenta and cyan neon trim, a glowing logo panel on top, a coin slot and a pickup tray. Right: the exact same vending machine smashed, front glass shattered, body dented, neon flickering, a few cans spilling out."
done
for s in 1111 1112; do
python gen.py holo_dragon_$s 1536 640 $s "pixel art, a long serpentine eastern dragon in flight seen from the side, flying to the right, whole body visible from head to tail, made of glowing cyan and magenta hologram light lines, advertisement hologram, solid pure black background, crisp pixels, no text"
done

SHEET="pixel art character sprite sheet, detailed 32-bit pixel art for a fighting game, the exact same character shown 4 times in a row with lots of space between them, full body strict side view in profile, the character faces right, normal realistic body proportions, fully clothed. Character:"
STANCE="1 fighting stance in profile facing right, fists raised,"
END="$GREEN, crisp pixels, no text, evenly spaced, no effects"
A="Poses left to right: $STANCE 2 walking to the right in mid-stride, front leg stepping forward, 3 walking to the right with the legs passing each other, 4 ducking low in a deep fighting crouch with bent knees, fists raised to protect the head. $END"
B="Poses left to right: $STANCE 2 a straight punch to the right, the front arm fully extended forward at shoulder height, 3 a high side kick to the right, one leg extended straight out at head height, 4 jumping high in mid-air with both knees pulled up to the chest, feet off the ground. $END"
C="Poses left to right: $STANCE 2 a flying jump kick in mid-air, one leg extended forward and down, the other leg bent, 3 grabbing forward with both hands clutching at chest height and leaning in, 4 throwing someone over the shoulder, upper body twisted back, both arms swinging back over the shoulder. $END"
D="Poses left to right: $STANCE 2 thrusting both open palms forward to the right as if releasing a power blast, 3 pressing two fingers to the temple, head lowered, concentrating, 4 both arms crossed high above the head, powering up. $END"
E="Poses left to right: 1 reeling backward from a hard hit to the face, head snapped back, arms flung out, 2 knocked through the air flying backward to the left, body almost horizontal and arched, legs trailing, 3 lying flat on the back on the ground with arms and legs relaxed, 4 getting back up on one knee with one hand on the ground. $END"
F="Poses left to right: $STANCE 2 blocking, guarding the face with both forearms raised up in front, knees slightly bent, 3 victory pose standing tall with one fist raised high above the head, 4 standing relaxed with arms crossed. $END"
NOVA="a young woman netrunner hacker with an average build, a loose oversized black techwear hoodie jacket with a high funnel collar zipped all the way up to the chin so no skin shows below the neck, baggy dark cargo trousers, sturdy boots, an asymmetrical platinum-white bob haircut with cyan tips, glowing cyan cybernetic eyes, fingerless gloves, a small cyberdeck on her wrist."
HOLLIS="a rugged scruffy man with shoulder-length dark messy hair and stubble, a worn sleeveless brown leather vest over a dirty grey shirt, red bandana around the neck, motorbike goggles on his head, fingerless gloves, a compound crossbow on his back with glowing orange bolts."
RIX="a lean young man with a messy dark undercut, an oversized orange bomber jacket with reflective silver stripes, one chrome cybernetic arm, black tank top, dark cargo pants, chunky high-top sneakers."
LUXE="a cyborg pop star woman with a mirror-chrome face and chrome hands, glowing magenta visor eyes, an oversized structured black couture coat closed up to a tall stand-up collar, wide-leg trousers, chunky platform boots, a holographic headset microphone, avant-garde fashion, fully covered."
for s in 1201 1202; do
for k in A B C D; do python gen.py f2_nova_${k}_$s 1920 576 $s "$SHEET $NOVA ${!k}"; done
for k in B C D E; do python gen.py f2_hollis_${k}_$s 1920 576 $s "$SHEET $HOLLIS ${!k}"; done
for k in A B C D E F; do python gen.py f2_rix_${k}_$s 1920 576 $s "$SHEET $RIX ${!k}"; done
for k in A B C D E F; do python gen.py f2_luxe_${k}_$s 1920 576 $s "$SHEET $LUXE ${!k}"; done
done
echo ALL_DONE
