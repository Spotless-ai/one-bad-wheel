# One Bad Wheel

An endless pixel-art driving game from Spotless057. Your shopping cart has one seized caster and a persistent pull to the right. Speed and traffic density build as you travel.

**[Play One Bad Wheel](https://spotless-ai.github.io/one-bad-wheel/)**

[Send playtest feedback](https://github.com/Spotless-ai/one-bad-wheel/issues).

Watch the highway shoulder. If a patrol car lights up behind you, dodge its braking pass. Dodge three brake checks and it starts coming at you from the side. Survive the first swipe and a second unit joins the chase.

Take Route 26 toward Millhaven or follow Exit 4 to Port Alder. Stay ahead of both cruisers and a helicopter joins the search. If its spotlight catches you, it radios your position to a federal van. The beam brightens when the van takes the call. Change your line before it reaches that spot. The first highway convoys leave wide gaps. Later formations come in staggered rows.

On the eight-lane expressway, look for the amber reflectors at the ends of the concrete divider. Steer through the paved openings to switch sides. Traffic on the other carriageway travels in the opposite direction.

At 10,000 metres the city begins. The Old Quarter opens into the towers of Grand Avenue, with cross traffic at fourteen intersections. Sidewalks and alleys are rideable up to the building walls.

The city ends at 20,000 metres, where the road opens onto the dry lake. Federal units peel off as you leave town. Watch for tumbleweeds crossing the pavement as the highway skirts the salt flat. At 30,000 metres a UFO starts its approach. More craft gather as the chase continues. When its light settles, steer clear before the beam comes down.

As the saucer leaves, the road gives way to the final encounter at 50,000 metres. A hand reaches in and lifts the yellow stripe off the highway. It can rake the pavement in a hooked sweep, lever up a broken road edge or send pieces of the centre stripe skipping down the lanes. Later it lifts two banks in succession. The undamaged pavement between them stays open. Your score is metres travelled and keeps climbing for as long as you survive.

The sidewalks on Main Street, Millhaven and Port Alder are rideable. Rolling onto grass brings the cart to a stop and ends the run. Streetlight and signal posts can stop the cart. Pedestrians walk the city sidewalks, while cars queue at red lights. Cyclists along the curb and in the road can be knocked down by moving traffic, including police. A near miss startles the driver and makes the car twitch and brake, but earns no points. Other drivers may steer wide or hit another vehicle; cruisers can dodge wrecks, brake behind them or crash when caught too close.

## Controls

On your first run, the title opens a short steering guide. Tap either half of the screen or press a steering key to start moving. Open **? → Steering controls** to see it again.

| Action | Keyboard | Touch or mouse |
| --- | --- | --- |
| Start | Space or Enter | Tap the title screen |
| Steer | Left / right arrow or A / D | Tap or hold the left or right half of the screen |
| Pause | P or Esc | Tap the pause icon |
| Retry after a crash | Space, Enter or R | Tap again |

Skim a bumper, corner or side panel and pull clear to trigger a brief **CLOSE** flash and startle the driver. Your score only increases with distance travelled.

Your best score is saved in this browser. After a crash, **Challenge a friend** shares a link with the traffic seed and your score. Anyone can open it and try the same run. Steering and route choices still affect the chase.

## Running and publishing

Open `index.html` in a browser to play locally. To host your copy on GitHub Pages, put these files in the root of your repository, then select **Settings → Pages → Deploy from a branch → main → / (root)**.

The theme is **Deep Pulse Intensity Demo**, supplied for One Bad Wheel. It plays at its original recorded tempo. The same recording continues through the UFO and hand encounters. The game draws the course and vehicles and synthesizes its vehicle sounds in the browser. The original 48-pose hand animation is included as a PNG atlas. Its editable sculpt and lighting are in `tools/bake_hand.py`.
