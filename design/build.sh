#!/bin/sh
# Re-renders the demo artwork. Needs Python with bpy (Blender 5.3) and Pillow. Takes about 40 minutes on two CPU cores.
set -e
cd "$(dirname "$0")"; mkdir -p renders
python pipe.py 1600 1200 56 "$PWD/renders/pipe.png" main
python garden.py table hero 1760 990 44 "$PWD/renders/table_hero.png"
for scene in court table terrace; do
  python garden.py $scene wide 1500 1000 44 "$PWD/renders/${scene}_wide.png"
  python garden.py $scene detail 1050 700 44 "$PWD/renders/${scene}_detail.png"
done
python plans.py
python export.py
