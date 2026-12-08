#!/usr/bin/env bash
# Zoombrawl round 3: clearly different duck and block, low attacks from the crouch, and a backward step that faces the foe.
cd "$(dirname "$0")"
eval "$(sed -n '/^export LORA/p;/^GREEN=/p;/^SHEET=/p;/^STANCE=/p;/^END=/p;/^NOVA=/p;/^HOLLIS=/p;/^RIX=/p;/^LUXE=/p' fighters_gen.sh)"
J="Poses left to right: $STANCE 2 ducking very low, squatting deep on both bent knees, head lowered to hip height, both forearms raised over the head for cover, 3 blocking while standing upright, both forearms crossed in front of the face, 4 crouching low on bent knees and punching straight forward to the right at hip height. $END"
K="Poses left to right: $STANCE 2 a low sweep kick, crouching on one bent leg with one hand on the ground, the other leg stretched straight out forward to the right along the ground, 3 stepping backward to the left while still facing right, the back foot reaching back behind, upper body leaning back, fists up, 4 stepping backward with both feet close together, still facing right, fists up. $END"
for s in 1201 1202 1203; do
  for c in NOVA HOLLIS RIX LUXE; do
    n=$(echo $c | tr A-Z a-z)
    python gen.py f3_${n}_J_$s 1920 576 $s "$SHEET ${!c} $J"
    python gen.py f3_${n}_K_$s 1920 576 $s "$SHEET ${!c} $K"
  done
done
echo ALL_DONE
