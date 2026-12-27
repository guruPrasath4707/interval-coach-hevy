# Interval Coach for Hevy

Guided run intervals and spoken countdowns for planks, saved to your [Hevy](https://www.hevyapp.com) workout history.

**Try it: https://interval-coach-hevy.vercel.app**

<p>
<img src="screenshots/1-setup.png" width="240" alt="Setup: sets, distance, target time and rest">
<img src="screenshots/2-live-run.png" width="240" alt="Live run: set 3 of 4 with the timer running">
<img src="screenshots/3-save-to-hevy.png" width="240" alt="Finished session with a Save to Hevy button">
</p>

## What it does

- **Run intervals:** set the distance, target time and jog. The app calls out each set, halfway, the last 10 seconds and when the target has passed.
- **GPS (beta, off by default):** shows distance and pace, and ends each run by itself when the distance is done. With a weak signal you tap **Finished run** instead.
- **Quick to start:** one-tap presets that keep your pace, and your last setup is remembered.
- **Holds:** a spoken countdown, so you don't have to look at your phone during a plank.
- **Save to Hevy:** each set is logged with its time, and its distance for runs. The workout note says whether the distance was measured or planned. Workouts are private unless you choose otherwise.
- **Works offline:** add it to your home screen and it opens without a signal. Save when you are back online.
- **Nothing gets lost:** completed sets stay on your device through a reload, lost signal or an expired login until you save or discard them. Retrying a save checks Hevy first, so it doesn't log the workout twice.

## Test it in two minutes

You need a Hevy account and a phone with the volume up.

1. Open the link, tap **Connect Hevy** and approve.
2. Choose **Plank / hold**, 1 set, 10 s hold, 0 s rest, and tap **Start**.
3. When it finishes, tap **Save to Hevy**.
4. Open Hevy. The workout is in your history.

## Limits

- Phone GPS is only accurate to a few metres, so short repeats are better timed by tapping. Without GPS, runs save the distance you planned.
- GPS has been tested with simulated movement, not yet on a real run.
- Vibration cues work on Android only.
- Keep the page open during a workout. The app asks the phone to keep the screen on.
- Reloading keeps your completed sets but ends the live workout.

## How it works

Plain HTML, CSS and JavaScript with a few [Vercel](https://vercel.com) functions. No dependencies, build step or database.

| File | Purpose |
| --- | --- |
| `engine.js` | Timer logic, with no page code so it can be tested |
| `gps.js` | Distance from phone locations, ignoring poor fixes and standing still |
| `sw.js`, `manifest.webmanifest` | Home screen install and offline use |
| `app.js`, `index.html` | Screens, speech, screen lock and unsaved sessions |
| `api/save.js` | Checks a session and posts it to Hevy |
| `api/oauth/`, `lib/session.js` | Hevy login. Tokens are kept in an encrypted, HTTP-only cookie |

Your location never leaves the phone. Hevy permissions: `modify-workout` to save sessions, `read-exercise` to find the Running and Plank exercises. See the [privacy page](https://interval-coach-hevy.vercel.app/privacy.html).

## Run your own copy

1. Create an OAuth app at https://developers.hevy.com with the two permissions above.
2. Set `REDIRECT_URI` in `lib/session.js` to `https://<your-domain>/api/oauth/callback`, and add the same address to your OAuth app.
3. Set `HEVY_CLIENT_ID` and `HEVY_CLIENT_SECRET` as environment variables in Vercel, then run `vercel --prod`.

Run the tests (Node 20 or later):

```sh
npm test
```

---

An independent companion app. Not made, sponsored or endorsed by Hevy.
