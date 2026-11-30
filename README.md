# One Bad Wheel

An endless pixel-art driving game from Spotless057. Your shopping cart has one seized caster and a persistent pull to the right. Thread past shoppers pulling out of parking bays, take the driveway onto Main Street, then pick a road at the fork. Market runs through town with oncoming traffic. Riverside follows the bank. From 900 to 1,200 metres the approaches open into a divided freeway with four lanes in each direction. The camera follows your cart at the same scale on phones. Speed and traffic density build as you travel.

**[Play One Bad Wheel](https://spotless-ai.github.io/one-bad-wheel/)**

## Controls

| Action | Keyboard | Touch or mouse |
| --- | --- | --- |
| Start | Space or Enter | Tap the title screen |
| Steer | Left / right arrow or A / D | Tap or hold the left or right half of the screen |
| Pause | P or Esc | Tap the pause icon |
| Retry after a crash | Space, Enter or R | Tap again |

Short taps correct the pull. Hold to turn harder. Passing a moving car with just a few pixels to spare earns **25 bonus points** once you clear it. Each metre adds another point. Your best score is saved in this browser.

The pause menu has sound and full-screen controls. Switching away from the game pauses a live run.

## Run or update

Open `index.html` with the project files in the same folder. It runs offline and has no build step. To update the live game, commit the changed files to `main`. GitHub Pages publishes from the repository root.

For a new copy, upload the project files to the root of a public repository. In **Settings → Pages**, select **Deploy from a branch**, choose **main** and **/(root)**, and save. [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

`course.js` handles steering, routes, traffic and points. `scene.js` draws the world, sparks and crash damage. `display.js` draws the lettering. `sound.js` synthesizes the wheels, traffic and impacts. `game.js` connects the simulation to the browser.

The cart and palette originate in the One Bad Wheel prototype. All scenery, vehicles, effects and lettering are drawn in code. All audio is synthesized locally. The game uses no third-party sprites, recordings, web fonts or game engine.
