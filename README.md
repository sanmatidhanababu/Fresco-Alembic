# Fresco Alembic

A 2D HTML5 Canvas alchemy game featuring a guided Renaissance distillation challenge.

## Run locally

Open `index.html` in a modern browser. The starter screen initializes a responsive, high-DPI canvas and runs its animation loop without additional dependencies or a build step.

The canvas includes a Renaissance dome laboratory with fresco panels, stone architecture, wooden scaffolding, a central walkway, and one interactive mosaic-decorated alembic network. Level 1 has one condenser, one elixir flask, and two valves: the Steam feed and Elixir outlet. Hover and click a valve or focus the canvas and use the arrow keys followed by Enter or Space. Move the pointer elsewhere over the canvas to shift the ambient light. Resizing the browser or game area updates the canvas dimensions automatically.

Flowing pipes carry a small number of moving liquid beads and condensation drops. Steam, flask heat, sentry alerts, and run outcomes use restrained visual effects that keep gameplay readable.

Two sentries patrol separate sections of the central walkway. Valve changes create simulated clanks, and active steam adds a periodic hiss; nearby sentries move from idle or patrol to suspicious, then alerted after repeated or loud noise. They return to patrol after the workshop stays quiet. Awareness states and sound pulses are shown in the scene and HUD; noise is simulated and never uses a microphone.

Original sound effects are synthesized locally with the Web Audio API, so no external audio assets are required. The soundtrack and effects include workshop ambience, liquid flow and condensation, valve movement, heating and cooling, overheating warnings, sentry footsteps and alerts, purification, and run outcomes. Audio starts after the tutorial is dismissed or another control is used, in accordance with browser autoplay rules. Use Master volume and Mute audio below the game to adjust playback in either level. If Web Audio is unavailable or blocked, the audio status reports that and gameplay remains available.

The first valve interaction starts Level 1's five-minute lime-plaster timer, with drying cracks spreading as time runs down. Open Steam and the Elixir outlet to warm the vapor; only vapor at or above 95% purity enters the condenser. Collect 0.12 units to complete the objective. The flask warms during collection and cools naturally when flow stops. Transfer slows above 60°C, warnings begin at 70°C, and 90°C ends the run; normal Level 1 completion stays below the safe-temperature threshold. The responsive HUD tracks the objective, timer, flask and condenser levels, valve states, purity, and temperature warnings.

The opening tutorial guides the three challenge steps and explains valve use, purity, and temperature safety. The on-screen objective updates as you progress. Press P or Escape to pause or resume; the timer and simulation stop while paused. Use Review tutorial to reopen the guide.

Completing Level 1 shows purity and elapsed-time results, unlocks Level 2, and offers restart and continue actions. Level 2, Twin Distillation, opens a split-lane scaffold scene around a central sentry walkway, with independent Solar and Lunar inputs, valves, condensers, and collection flasks. Its three-minute plaster timer is shared, but Solar needs 0.12 units at 95% purity while Lunar needs 0.14 units at 97%; the HUD tracks each target separately and liquid cannot cross between routes. Victory requires both flasks to meet their own volume and purity targets. Flask heat rises faster and cools more slowly than in Level 1: warnings begin at 58°C and 74°C ends the run. Closing a lane's valves after meeting its target stops collection and lets its flask cool while the other route runs. Valve clanks and steam hiss can make the patrolling sentries suspicious or alert; the Level 2 field notes explain the routes and controls when the level opens. If the plaster dries or either flask overheats, the failure results offer a retry for the active level. Level unlock and completion states last for the current page session.
