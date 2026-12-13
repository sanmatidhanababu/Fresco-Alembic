# Fresco Alembic

A 2D HTML5 Canvas alchemy simulation game featuring condensation puzzles, flask temperature management, and stealth challenges.

## Run locally

Open `index.html` in a modern browser. The starter screen initializes a responsive, high-DPI canvas and runs its animation loop without additional dependencies or a build step.

The canvas includes a Renaissance dome laboratory with fresco panels, stone architecture, wooden scaffolding, a central walkway, and an interactive mosaic-decorated alembic. Opening the steam-feed valve heats and drains the reservoir into the condensers; condensation accumulates there until an outlet valve transfers it to its collection flask. Closing the feed stops new steam, while open outlets can drain stored condensate; closed valves block their connected flow. Hover and click valves or use the arrow keys and Enter to operate them. Move the pointer elsewhere over the canvas to shift the ambient light. Resizing the browser or game area updates the canvas dimensions automatically.

The first valve interaction starts a three-minute lime-plaster timer, with drying cracks spreading as time runs down. Flask temperatures rise with collected hot condensate and cool naturally when flow stops; readings warn at 70°C, reduce transfer efficiency above 60°C, and cause a loss at 90°C. The plaster deadline or an overheated flask ends the run. The responsive HUD tracks the level and current objective, flask temperatures and fill levels, condenser levels, valve states, purification progress, and overheating warnings alongside the pause controls.

To isolate pure elixir, open the steam feed and West outlet while keeping the East outlet closed. Heat raises condensation purity from 90% to 100%; fractions below the 95% target or produced with an incorrect valve configuration are routed to the East waste condenser. Only condensate at or above 95% purity enters the West flask, and collecting 0.12 units of it completes the experiment. The HUD displays current purity and collection progress; opening both outlets or selecting East does not satisfy the target.

The opening tutorial explains valve use, liquid routing, temperature safety, and the purification goal. Hover and click a valve with the mouse, or focus the canvas and use the arrow keys followed by Enter or Space. Press P or Escape to pause or resume; the timer and simulation stop while paused. Use Review tutorial to reopen the guide. The control bar tracks tutorial completion for the current page session.

The current version is an environment and simulation foundation with a first purification objective; other advanced gameplay is not implemented yet.
