# skill-lab

Makes the before and after pictures of the skill sheet (/admin/skills). Not part of the website.

One test scene (`src/world.js`): a valley with mountains, a river, a forest, a town, a carriage and a dragon.

- `src/styles.js`: the 18 art styles
- `src/fx.js`: effects such as fire, rain and magic
- `src/looks.js`: textures, light, terrain and the tool tests (n8ao, Recast, Jolt, meshoptimizer, FastNoiseLite)
- `cat/rows.py`: every row of the sheet

To run it: `npm install`, `npm run build`, then

    python3 shot.py 8801 paper-cutout fire@.4   # one picture each, in shots/ (name@moment of the loop)
    python3 film.py 0 paper-cutout              # a 4 second loop, in media/
    python3 pack.py                             # makes public/skills and server/data/skill-rows.json, which fills an empty sheet

Needs Python with playwright and Pillow, and FFmpeg. `blend.py` also needs `pip install bpy`.

A row that is new after the sheet was filled goes in with the save_skill tool.

To add a style, add an entry to `src/styles.js` with the same scene, so it can be compared with the others.
