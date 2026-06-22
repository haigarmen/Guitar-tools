# Guitar Tools

A growing collection of free, interactive web tools for guitarists and tinkerers.
Built to make the invisible parts of an instrument's signal chain visible — and to
double as teaching material for design and digital-proficiency students.

## Apps

### Signal Lab
A passive pickup tone-circuit visualizer. Every curve is a real RLC transfer
function, not a faked shape: the pickup is modeled as an inductor plus its DC
resistance, which combines with the tone cap, cable capacitance, and amp input
to form the resonant low-pass filter that gives each guitar its voice.

Adjust the pickup, pots, caps, cable length, and amp input impedance, and watch
the frequency response and resonant peak update live. Freeze a curve to overlay
and compare configurations.

The physics lives in a single readable `gainDb()` function in
`src/apps/signal-lab/SignalLab.jsx` — change a constant and the curve responds,
which makes it a useful "technology as a creative tool" demonstration.

## Run locally

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

## Build

```bash
npm run build      # outputs to dist/
npm run preview    # serve the production build locally
```

## Project layout

```
src/
  main.jsx                     # entry point — renders the active app
  index.css                    # global reset
  apps/
    signal-lab/
      SignalLab.jsx            # the Signal Lab tool (self-contained)
```

Each tool is self-contained under `src/apps/`, so adding the next one is a matter
of dropping in a new folder and pointing `main.jsx` at it (or adding a small
router when there's more than one).

## License

MIT
