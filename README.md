# One Bad Wheel

An endless pixel-art driving game from Spotless057. 

**[Play One Bad Wheel](https://spotless-ai.github.io/one-bad-wheel/)**

[Send playtest feedback](https://github.com/Spotless-ai/one-bad-wheel/issues).

[Sound effect credits and licenses](SOUNDS.md)

## Controls

On your first run, the title opens a short steering guide. Tap either half of the screen or press a steering key to start moving. Open **? → Steering controls** to see it again.

| Action | Keyboard | Touch or mouse |
| --- | --- | --- |
| Start | Space or Enter | Tap the title screen |
| Steer | Left / right arrow or A / D | Tap or hold the left or right half of the screen |
| Pause | P or Esc | Tap the pause icon |
| Retry after a crash | Space, Enter or R | Tap again |

In the pause menu, turn **Music** off to hear just the cart and the road. **Mute all** silences both. This browser remembers each setting.

Your best score is saved in this browser. After a crash, **Challenge a friend** shares a link with the traffic seed and your score. Anyone can open it and try the same run. Steering and route choices still affect the chase.

## Losing a patrol

Pass a car and line it up between the cart and the cruiser. If traffic blocks every pursuing driver's view, the last star turns pale blue and your wanted level falls. A helicopter can still spot you in the open. Passing under a flyover interrupts its searchlight.

## Run and publish

Open `index.html` in a browser with the project files beside it. To test over a local network, run `python -m http.server 8000` from the project folder and open `http://localhost:8000/` on the host computer.

For GitHub Pages, put the files at the root of the repository. Under **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/ (root)**, then save. Future pushes to that branch update the site.
