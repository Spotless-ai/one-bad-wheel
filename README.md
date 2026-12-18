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
| Start a fresh road after a crash | Space, Enter or R | Tap again |
| Retry the same road | F | Tap Same Road |

In the pause menu, turn **Music** off to hear just the cart and the road. **Mute all** silences both. This browser remembers each setting.

Your score is the distance you travel. **Same Road** repeats the starting layout, traffic and weather so you can try another line or take a different exit. The game keeps your best distance on that road until you start a fresh one. Your overall record stays in this browser.

Watch for turn signals as you catch up. A driver who spots you in the next lane can cancel a merge. Once the car starts moving across, give it room to finish.

After a crash, **Challenge a friend** shares a link with the traffic seed and your score. Anyone can open it and try the same run. Retries on a challenge link keep the original road and target.

## Losing a patrol

Pass a car and line it up between the cart and the cruiser. Downtown, cutting just ahead of crossing traffic can do the same thing. If traffic blocks every pursuing driver's view, the last star turns pale blue and your wanted level falls. A helicopter can still spot you in the open. Passing under a flyover interrupts its searchlight.

At a highway split, watch the cruiser's indicator. Draw it toward the exit, then stay on the highway while the lanes still overlap. If the whole patrol takes the other branch, you can lose them. A cruiser that follows you stays in the chase.

## Run and publish

Open `index.html` in a browser with the project files beside it. To test over a local network, run `python -m http.server 8000` from the project folder and open `http://localhost:8000/` on the host computer.

For GitHub Pages, put the files at the root of the repository. Under **Settings → Pages**, choose **Deploy from a branch**, select **main** and **/ (root)**, then save. Future pushes to that branch update the site.
