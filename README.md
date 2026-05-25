# Recursive Combat Model — Local Webapp v10

This is the straightforward, no-build version of the recursive combat model.

## How to run

1. Unzip the package.
2. Open `index.html` in Chrome, Edge, Firefox, or Safari.
3. Change units/settings and the active section will auto-update.

No npm, no Vite, no React install, no terminal required.


## Optimization update

- Long count-curve searches now run through a browser worker when available, with the exact main-thread calculator kept as a fallback.
- Hit/crit distributions use numeric keys instead of repeated string parsing in the hottest loops.
- Large attack-package distributions use logarithmic convolution rather than convolving one package at a time.
- Battle results are cached across repeated curve and tab calculations.
- Non-attacking sides short-circuit unresolved battles instead of burning through every max-turn round.
- Target-win labels now follow the configured Target Win Rate instead of assuming 50%.

## Rules table alignment

- Weapon presets now match the provided table:
  - Unarmed hits on 5+.
  - Sword and Mace hit on 2+.
  - Spear and Rifle hit on 3+.
  - Pistol hits on 4+.
  - Sniper hits on 3+, crits on 5+, ignores armor, helmet, and cover, and costs 2 actions.
  - MultiCRIT/HIT uses floor(roll / 2) hits.
  - NonProjectile Artillery and Beast Attack use floor(roll / 3) crits.
- Mace and Spear ignore armor.
- Beast ladder presets use Beast Attack while retaining the special-unit attacks-per-turn and durability table.
- Defense bonuses follow the table: armor and shield apply only while not in cover; armor, helmet, shield, and cover each add +1 when active.

## What is new in v8

- Added **Unarmed** as a default unit.
  - 1 attack / turn
  - 5+ to hit
  - 6+ to crit
  - natural 6 cascades
  - durability 1, dies to any hit/crit
- Removed the old generic **Beast** preset. Use the named beast ladder instead: Minor Beast through Apex Beast.
- Loading older saved data now drops retired locked presets, while keeping your custom units.

## What is new in v7

- Graph rendering is decimated for large curves, so high-count searches stay much smoother.
- Graph hover is now throttled with animation frames instead of redrawing on every mouse event.
- Point Balancing now clearly shows a green **finished** message when all four calculation steps are complete.
- During long calculations, the balance graph updates less frequently so the chart itself does not slow the math down.

## What is new in v6

- **Point Balancing can now search above 100 units.**
- Added a separate **Max Balance Count** setting, defaulting to 200.
- Increased default **Max Pistol Count** to 150 so pistol-relative value can also go above 100.
- Point Balancing now runs in visible incremental steps:
  - direct valued-unit equivalence
  - reverse equivalence
  - valued unit vs pistols
  - target unit vs pistols
- The progress bar and status text update as counts are tested, so you can see the calculation is still working.
- Long point-balancing runs can be canceled/restarted simply by changing a setting or selection.

## v4 graph improvements

- Graphs auto-frame the X-axis around the meaningful transition region where win score moves from about 1% to 99%. Count searches also stop once they hit the selected auto-stop win rate, unless the target win rate is higher.
- Hover over a graph to see the selected count, win score, true win chance, draw chance, and unresolved chance.
- The 1% and 99% probability guides are shown as faint dashed horizontal lines.

## v3 special units

Added the special-unit ladder from the table:

- Hero — 2 attacks / turn, durability 2
- Minor Beast — 2 attacks / turn, durability 3
- Feral Beast — 3 attacks / turn, durability 5
- Brutal Beast — 4 attacks / turn, durability 7
- Elder Beast — 5 attacks / turn, durability 9
- Ancient Beast — 6 attacks / turn, durability 11
- Mythic Beast — 7 attacks / turn, durability 13
- Apex Beast — 8 attacks / turn, durability 15

Hero uses the standard 4+ hit, 6+ crit, natural 6 cascading profile because the table only defines its attacks and durability. Beast ladder units use the Beast Attack profile: floor(roll / 3) crits, natural 6 cascades, and 100% attack opportunity.

## What it models

- Natural 6 cascading crit recursion
- Crits on 5+ without cascading unless the roll is a natural 6
- Simultaneous battle rounds
- Draws as half-wins
- Durability reset each turn
- Attack opportunity gates, such as melee at 50%
- Action-cost cooldowns, such as a sniper or artillery firing every other turn
- Armor, helmet, shield, and cover as incoming hit-threshold modifiers, including weapon-specific ignored defenses
- Custom unit creation, duplication, deletion, import, and export
- Any-vs-any dueling between unit stacks
- Pistol-equivalent value by decimal interpolation at the target win rate

## Practical performance notes

This app uses exact probability state expansion, so huge duels can get heavy quickly.

Useful settings:

- **Max Pistol Count** controls pistol-equivalent searches.
- **Max Duel Count** controls the duel tab count curve.
- **Max Balance Count** controls the point-balancing direct/reverse equivalence search.
- **Max Battle Turns** controls how long a simulated battle can run before unresolved probability is reported.

For very large point balancing, raise **Max Balance Count** first. The auto-stop threshold will cut off the search after the win chance is effectively certain. If the browser still feels slow, lower **Max Battle Turns** before lowering the count limit.

The most expensive cases are many units vs many units, high durability vs low crit chance, and high max-turn limits.

## Saving custom units

Custom units are saved in your browser automatically using local storage.

You can also use **Export Units JSON** to save a copy, and **Import JSON** to load it later or move it to another computer.

## Files

- `index.html` — open this to run the app
- `app.js` — model logic and UI behavior
- `styles.css` — styling


## v10 update

- Added a Stop Calculation control.
- Menu, button, input, and tab interactions now cancel stale in-progress calculations before scheduling the new one.
- Pistol valuation and duel count curves now run incrementally like Point Balancing, so the page can breathe between count steps.
- Progress/status bar now shows queued, running, stopped, and finished states.
