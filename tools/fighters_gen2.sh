#!/usr/bin/env bash
# Zoombrawl round 2b: the poses round 2 missed (grab and throw, jump, flying backward, lying flat).
cd "$(dirname "$0")"
eval "$(sed -n '/^export LORA/p;/^GREEN=/p;/^SHEET=/p;/^STANCE=/p;/^END=/p;/^NOVA=/p;/^HOLLIS=/p;/^RIX=/p;/^LUXE=/p' fighters_gen.sh)"
G="Poses left to right: $STANCE 2 lunging forward to the right and grabbing with both arms reaching out at chest height, hands open, 3 lifting someone high overhead with both arms raised straight up, knees bent, 4 hurling forward to the right with both arms swung forward and down, leaning forward. $END"
H="Poses left to right: $STANCE 2 jumping high in mid-air with both knees tucked up to the chest, feet off the ground, 3 knocked through the air flying backward to the left, body horizontal, head on the left, legs trailing on the right, 4 lying flat on the back on the ground, head on the left, arms and legs relaxed. $END"
for s in 1201 1202 1203; do
  python gen.py f2_nova_G_$s 1920 576 $s "$SHEET $NOVA $G"
  python gen.py f2_rix_H_$s 1920 576 $s "$SHEET $RIX $H"
  python gen.py f2_luxe_H_$s 1920 576 $s "$SHEET $LUXE $H"
  python gen.py f2_rix_G_$s 1920 576 $s "$SHEET $RIX $G"
  python gen.py f2_luxe_G_$s 1920 576 $s "$SHEET $LUXE $G"
  python gen.py f2_hollis_G_$s 1920 576 $s "$SHEET $HOLLIS $G"
done
echo ALL_DONE
