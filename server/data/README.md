# server/data

`exercises.json` is the exercise library for the Life → Workout tab: about 870 exercises with
names, muscles, equipment and step-by-step instructions.

- Source: [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db), trimmed to the
  fields the app uses. The exercise text is public domain (The Unlicense).
- The photos are **not** in this repo. The app loads them from that project's GitHub
  (`raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/<id>/<n>.jpg`), because
  their copyright is unclear (see the upstream README). Keep it that way: don't copy them in.

To refresh: download `dist/exercises.json` from the upstream repo and run the trim again
(fields kept: id, name, level, equipment, category, force, primary, secondary, steps, img).
