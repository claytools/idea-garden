# Pond Light Lab

A group activity for fourth-grade science (NC PS.4.3.1 and PS.4.3.2). One Chromebook, 2–8 students, six driver turns: source, reflection, angle, refraction, absorption, evidence.

Static files only. No build step, no accounts, no student names, nothing stored.

## Run it

- On GitHub Pages it lives at `/light-lab/` under the site root.
- Locally: open `light-lab/index.html` in Chrome, or from the repo root run
  `python3 -m http.server 8000` and visit `http://localhost:8000/light-lab/`.

## Files

- `index.html` — page shell
- `styles.css` — layout and scene styles
- `optics.js` — the light model (straight segments, equal-angle reflection, air-to-water refraction with n = 1.33). Every beam drawn and every hit check comes from `trace()`.
- `app.js` — the pond scene, the six steps, and driver handoffs

## Driver rotation

Turns go in seat order. Groups of 2–6 get one driver per step. With 7, step 6 is split across two drivers. With 8, step 3 is split as well.

Absorption readings are simulated and labelled that way on screen.
