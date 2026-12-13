# Fresco Alembic

Fresco Alembic is a Renaissance-inspired, two-level alchemy and stealth game built with HTML, CSS, and JavaScript. Operate a mosaic-decorated copper alembic, guide vapor through its valves and condensers, and isolate pure elixir before the lime plaster dries. In the second level, manage two independent distillation lanes while sentries react to workshop noise.

## Run the game

1. Download or clone this project.
2. Open `index.html` directly in a modern desktop or mobile browser.
3. Choose **Play** for the guided first level, or use **Level selection**, **Instructions**, or **Settings** from the main menu.

No package installation, build step, server, or external assets are required. The game uses relative links to `style.css` and `game.js`, so keep these files alongside `index.html`. Use a current browser with HTML Canvas 2D support; Web Audio is optional, and the game remains playable if it is unavailable or blocked.

## How to play

Open the **Steam** feed and the matching elixir outlet to heat the vessel and run vapor through the distillation route. Keep the route open while the vapor reaches the required purity and the collection flask fills. The HUD shows the timer, objective, valve states, purity, flask fill, temperature, and sentry awareness.

The plaster timer starts with the first valve operation. A run ends in failure if the plaster dries or a collection flask reaches its critical temperature. Flasks cool naturally when collection stops. In Level 2, close both valves on a completed lane to stop collection and cool that flask while working on the other route.

### Level 1 — The First Distillation

- One guided alembic route and one elixir flask.
- Collect at least **0.12 units** at **95% purity**.
- The plaster deadline is **five minutes**.
- Flask transfer slows above **60°C**, the warning begins at **70°C**, and **90°C** is critical.

### Level 2 — Twin Distillation

Complete both routes before the shared **three-minute** plaster deadline:

| Route | Target | Minimum purity |
| --- | ---: | ---: |
| Solar | 0.12 units | 95% |
| Lunar | 0.14 units | 97% |

The lanes have independent inputs, valves, condensers, and flasks; their liquids do not mix. Flask transfer slows above **48°C**, warnings begin at **58°C**, and **74°C** is critical. Steam and valve noise can make nearby sentries suspicious or alert. Let the workshop quiet down to allow awareness to recover.

Level 2 unlocks when Level 1 is completed. Level 2 completion and unlock progress are kept for the current page session and reset when the page is reloaded.

## Controls

- **Mouse:** Hover over a valve to identify it; click to open or close it.
- **Keyboard:** Focus the canvas, use the arrow keys to select a valve, then press **Enter** or **Space** to toggle it.
- **Pause / resume:** Press **P** or **Escape**, or use the on-screen pause button.
- **Menu navigation:** Use the on-screen buttons for level selection, instructions, settings, restart, retry, and returning to the main menu. **Escape** backs out of Instructions, Level Selection, Settings, and the tutorial; it also returns from results to the main menu.

## Progression and results

The pause menu stops the simulation and provides Resume, Settings, Restart level, and Main menu actions. Victory and failure screens show the run outcome, purity, and elapsed time; they offer restart or retry and navigation to level selection or the main menu. Completing Level 1 unlocks Level 2, whose victory requires both collection targets. Progress is session-only and resets when the page is reloaded.

## Audio and accessibility

Sound effects and ambience are synthesized locally with the Web Audio API; there are no bundled audio files or microphone access. Audio starts after user interaction, subject to browser autoplay rules. Adjust **Master volume** or **Mute audio** in Settings; the controls apply to both levels. If audio is unavailable, the game reports its status and continues without sound.

Menus provide keyboard focus management, and the interface adapts to smaller screens and reduced-motion preferences. The canvas resizes with the game area and caps its rendering pixel ratio to keep high-density displays efficient.

## Technologies and project files

- **HTML5:** Page structure, menus, HUD, and Canvas element.
- **CSS:** Responsive layout, Renaissance-inspired styling, and transitions.
- **JavaScript:** Game state, input, delta-time simulation, level progression, and rendering.
- **Canvas 2D:** Architecture, alembic apparatus, liquid flow, sentries, and visual effects.
- **Web Audio API:** Locally synthesized music and sound effects.

The project is intentionally dependency-free:

- `index.html` — launch page and accessible game interface.
- `style.css` — presentation and responsive layouts.
- `game.js` — simulation, controls, rendering, audio, and progression.
- `README.md` — setup and gameplay guide.
