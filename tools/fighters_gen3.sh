#!/usr/bin/env bash
# Zoombrawl round 2c: a real walk cycle for Rix and Luxe's knockdown poses in her chrome look.
cd "$(dirname "$0")"
eval "$(sed -n '/^export LORA/p;/^GREEN=/p;/^SHEET=/p;/^STANCE=/p;/^END=/p;/^RIX=/p;/^LUXE=/p;/^A=/p;/^E=/p' fighters_gen.sh)"
for s in 1203 1204 1205; do
  python gen.py f2_rix_A_$s 1920 576 $s "$SHEET $RIX $A"
  python gen.py f2_luxe_E_$s 1920 576 $s "$SHEET $LUXE $E"
done
echo ALL_DONE
