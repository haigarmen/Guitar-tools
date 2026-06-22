import React, { useState, useMemo } from "react";

// ─────────────────────────────────────────────────────────────
// Guitar Signal Lab — passive tone-circuit frequency visualizer
//
// Models a passive electric-guitar pickup feeding a tone/volume
// network, a cable, and an amp input. The pickup is an inductor
// (L) in series with its DC resistance (R). That combines with
// the total shunt capacitance (tone cap when engaged, plus cable,
// plus amp input) to form a resonant RLC low-pass filter — the
// thing that gives each guitar its voice.
//
// The math is a real transfer function H(f), not a fake curve.
// ─────────────────────────────────────────────────────────────

const PICKUPS = {
  "PAF Humbucker": { L: 4.5, R: 8000 },
  "Overwound Humbucker": { L: 8.0, R: 14000 },
  "Single Coil": { L: 2.5, R: 6000 },
  "Overwound Single": { L: 3.2, R: 10000 },
};

const TONE_CAPS = {
  "10nF (.010µF)": 10e-9,
  "22nF (.022µF)": 22e-9,
  "47nF (.047µF)": 47e-9,
  "100nF (.100µF)": 100e-9,
};

const CABLES = {
  "10ft (~390pF)": 390e-12,
  "20ft (~780pF)": 780e-12,
  "30ft (~1170pF)": 1170e-12,
  "Coiled (~2500pF)": 2500e-12,
};

const POTS = { "250kΩ": 250e3, "500kΩ": 500e3, "1MΩ": 1e6 };
const AMP_Z = { "1MΩ Tube": 1e6, "500kΩ": 500e3, "250kΩ": 250e3, "10MΩ Buffer": 10e6 };

// Complex number helpers (z = [re, im])
const cAdd = (a, b) => [a[0] + b[0], a[1] + b[1]];
const cMul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cDiv = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const cInv = (a) => cDiv([1, 0], a);
const cAbs = (a) => Math.hypot(a[0], a[1]);

// Impedance of a capacitor at angular freq w:  1 / (jwC)
const zCap = (C, w) => (C <= 0 ? [1e18, 0] : [0, -1 / (w * C)]);
// Parallel combination of two complex impedances
const cPar = (a, b) => cDiv(cMul(a, b), cAdd(a, b));

// Compute gain in dB at frequency f for a given circuit state.
function gainDb(f, s) {
  const w = 2 * Math.PI * f;
  const { L, R } = s.pickup;

  // Source: pickup = R + jwL
  const zSource = [R, w * L];

  // ---- Shunt load to ground (everything after the pickup, in parallel) ----
  // Volume pot wiper at full up ≈ pot acts as load to ground (simplified
  // full-volume model: Rvol in parallel with the rest).
  let shunt = [s.volPot, 0];

  // Tone branch: tonePot (rolled by toneAmt) in series with tone cap, to ground
  // toneAmt 0..1 — at 0 the pot is fully in (max resistance, cap barely loads),
  // at 1 the pot is shorted (cap fully engaged, treble dumped).
  const toneR = s.tonePot * (1 - s.toneAmt) + 0.5; // avoid 0
  const zToneBranch = cAdd([toneR, 0], zCap(s.toneCap, w));
  shunt = cPar(shunt, zToneBranch);

  // Cable + amp input capacitance & resistance all shunt to ground
  shunt = cPar(shunt, zCap(s.cableC, w));
  shunt = cPar(shunt, [s.ampZ, 0]);

  // Voltage divider: Vout/Vin = Zshunt / (Zsource + Zshunt)
  const H = cDiv(shunt, cAdd(zSource, shunt));
  let g = 20 * Math.log10(cAbs(H));

  // Volume rolloff (audio taper approximation) shifts whole curve down
  if (s.volAmt < 1) {
    const taper = Math.pow(s.volAmt, 2.2); // log/audio feel
    g += 20 * Math.log10(Math.max(taper, 1e-4));
  }
  return g;
}

const FMIN = 20, FMAX = 20000;
const logF = (t) => FMIN * Math.pow(FMAX / FMIN, t); // t:0..1 -> freq

function Knob({ label, value, onChange }) {
  const pct = Math.round(value * 100);
  return (
    <div className="knob">
      <div className="knob-top">
        <span className="knob-label">{label}</span>
        <span className="knob-val">{pct}</span>
      </div>
      <input
        type="range" min="0" max="1" step="0.01"
        value={value} onChange={(e) => onChange(parseFloat(e.target.value))}
        aria-label={label}
      />
    </div>
  );
}

function Select({ label, value, options, onChange }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

export default function SignalLab() {
  const [pickupName, setPickupName] = useState("PAF Humbucker");
  const [tonePotName, setTonePotName] = useState("500kΩ");
  const [volPotName, setVolPotName] = useState("500kΩ");
  const [toneCapName, setToneCapName] = useState("22nF (.022µF)");
  const [cableName, setCableName] = useState("10ft (~390pF)");
  const [ampName, setAmpName] = useState("1MΩ Tube");
  const [toneAmt, setToneAmt] = useState(1);
  const [volAmt, setVolAmt] = useState(1);
  const [frozen, setFrozen] = useState([]);

  const state = {
    pickup: PICKUPS[pickupName],
    tonePot: POTS[tonePotName],
    volPot: POTS[volPotName],
    toneCap: TONE_CAPS[toneCapName],
    cableC: CABLES[cableName],
    ampZ: AMP_Z[ampName],
    toneAmt, volAmt,
  };

  const N = 320;
  const curve = useMemo(() => {
    const pts = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const f = logF(t);
      pts.push({ f, g: gainDb(f, state) });
    }
    return pts;
  }, [pickupName, tonePotName, volPotName, toneCapName, cableName, ampName, toneAmt, volAmt]);

  // Resonant peak detection
  const peak = useMemo(() => {
    let best = curve[0];
    for (const p of curve) if (p.g > best.g) best = p;
    return best;
  }, [curve]);

  // ── Plot geometry ──
  const W = 720, Hh = 360, padL = 46, padR = 16, padT = 18, padB = 34;
  const gMin = -36, gMax = 12;
  const xOf = (f) => padL + (Math.log(f / FMIN) / Math.log(FMAX / FMIN)) * (W - padL - padR);
  const yOf = (g) => padT + (1 - (g - gMin) / (gMax - gMin)) * (Hh - padT - padB);

  const pathFrom = (pts) =>
    pts.map((p, i) => `${i ? "L" : "M"}${xOf(p.f).toFixed(1)} ${yOf(p.g).toFixed(1)}`).join(" ");

  const gridF = [50, 100, 200, 500, 1000, 2000, 5000, 10000];
  const gridG = [-36, -24, -12, 0, 12];

  const freezeColors = ["#6ee7b7", "#fcd34d", "#fca5a5", "#c4b5fd", "#7dd3fc"];

  return (
    <div className="lab">
      <style>{CSS}</style>

      <header className="lab-head">
        <div className="brand">
          <span className="brand-dot" />
          <h1>Signal&nbsp;Lab</h1>
        </div>
        <p className="tag">Passive pickup tone-circuit visualizer — every curve is the real RLC transfer function.</p>
      </header>

      <div className="grid">
        {/* ── Controls ── */}
        <aside className="panel card">
          <div className="block">
            <h2>1 — Source</h2>
            <Select label="Pickup" value={pickupName} options={Object.keys(PICKUPS)} onChange={setPickupName} />
            <p className="hint">{state.pickup.L} H · {(state.pickup.R / 1000).toFixed(1)} kΩ</p>
          </div>

          <div className="block">
            <h2>2 — Tone &amp; Volume</h2>
            <Select label="Tone pot" value={tonePotName} options={Object.keys(POTS)} onChange={setTonePotName} />
            <Select label="Tone cap" value={toneCapName} options={Object.keys(TONE_CAPS)} onChange={setToneCapName} />
            <Knob label="Tone" value={toneAmt} onChange={setToneAmt} />
            <Select label="Volume pot" value={volPotName} options={Object.keys(POTS)} onChange={setVolPotName} />
            <Knob label="Volume" value={volAmt} onChange={setVolAmt} />
          </div>

          <div className="block">
            <h2>3 — Output load</h2>
            <Select label="Cable" value={cableName} options={Object.keys(CABLES)} onChange={setCableName} />
            <Select label="Amp input Z" value={ampName} options={Object.keys(AMP_Z)} onChange={setAmpName} />
          </div>
        </aside>

        {/* ── Scope ── */}
        <section className="scope card">
          <div className="scope-top">
            <div className="readout">
              <span className="ro-label">Resonant peak</span>
              <span className="ro-big">{peak.f >= 1000 ? (peak.f / 1000).toFixed(2) + " kHz" : Math.round(peak.f) + " Hz"}</span>
              <span className="ro-sub">{peak.g > 0 ? "+" : ""}{peak.g.toFixed(1)} dB</span>
            </div>
            <div className="scope-btns">
              <button onClick={() => setFrozen((f) => [...f, curve].slice(-5))}>Freeze curve</button>
              <button className="ghost" onClick={() => setFrozen([])} disabled={!frozen.length}>Clear</button>
            </div>
          </div>

          <svg viewBox={`0 0 ${W} ${Hh}`} className="plot" role="img" aria-label="Frequency response curve">
            {/* grid */}
            {gridG.map((g) => (
              <g key={g}>
                <line x1={padL} x2={W - padR} y1={yOf(g)} y2={yOf(g)} className="grid" />
                <text x={padL - 6} y={yOf(g) + 3} className="ax" textAnchor="end">{g}</text>
              </g>
            ))}
            {gridF.map((f) => (
              <g key={f}>
                <line x1={xOf(f)} x2={xOf(f)} y1={padT} y2={Hh - padB} className="grid" />
                <text x={xOf(f)} y={Hh - padB + 16} className="ax" textAnchor="middle">
                  {f >= 1000 ? f / 1000 + "k" : f}
                </text>
              </g>
            ))}
            {/* frozen */}
            {frozen.map((fc, i) => (
              <path key={i} d={pathFrom(fc)} className="frozen"
                style={{ stroke: freezeColors[i % freezeColors.length] }} />
            ))}
            {/* live */}
            <path d={pathFrom(curve)} className="live" />
            {/* peak marker */}
            <circle cx={xOf(peak.f)} cy={yOf(peak.g)} r="4" className="peak" />
          </svg>
        </section>
      </div>

      <p className="foot">
        Try this: switch to a single coil, then drag the cable from 10 ft to coiled — watch the resonant
        peak slide down and the highs disappear. That capacitance is why long cables sound dull.
      </p>
    </div>
  );
}

const CSS = `
.lab{--bg:#0d1117;--panel:#161b22;--line:#21303f;--ink:#e6edf3;--dim:#7d8da0;
  --accent:#ff5a3c;--live:#ff5a3c;--grid:#1c2733;
  font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--ink);
  min-height:100vh;padding:28px clamp(14px,4vw,48px);box-sizing:border-box;}
.lab *{box-sizing:border-box;}
.lab-head{margin-bottom:22px;}
.brand{display:flex;align-items:center;gap:11px;}
.brand-dot{width:11px;height:11px;border-radius:50%;background:var(--accent);
  box-shadow:0 0 14px 2px var(--accent);}
.lab h1{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:clamp(26px,4vw,38px);
  letter-spacing:-.02em;margin:0;}
.tag{color:var(--dim);font-size:14px;margin:6px 0 0;max-width:60ch;}
.grid{display:grid;grid-template-columns:312px 1fr;gap:18px;align-items:start;}
@media(max-width:860px){.grid{grid-template-columns:1fr;}}
.scope{position:sticky;top:18px;}
@media(max-width:860px){.grid{grid-template-columns:1fr;}.scope{position:static;}
  .panel{order:2;}.scope{order:1;}}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px;}
.scope-top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:12px;gap:12px;}
.readout{display:flex;flex-direction:column;line-height:1.1;}
.ro-label{font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:var(--dim);}
.ro-big{font-family:'Space Grotesk',sans-serif;font-size:30px;font-weight:700;color:var(--accent);}
.ro-sub{font-size:13px;color:var(--dim);font-variant-numeric:tabular-nums;}
.scope-btns{display:flex;gap:8px;}
.scope-btns button{background:var(--accent);color:#160a06;border:0;border-radius:8px;
  padding:8px 13px;font-weight:600;font-size:13px;cursor:pointer;}
.scope-btns button:hover{filter:brightness(1.08);}
.scope-btns .ghost{background:transparent;color:var(--dim);border:1px solid var(--line);}
.scope-btns .ghost:disabled{opacity:.4;cursor:not-allowed;}
.plot{width:100%;height:auto;display:block;}
.grid line.grid,.grid .grid{stroke:var(--grid);}
.plot .grid{stroke:var(--grid);stroke-width:1;}
.plot .ax{fill:var(--dim);font-size:10px;font-variant-numeric:tabular-nums;}
.plot .live{fill:none;stroke:var(--live);stroke-width:2.4;
  filter:drop-shadow(0 0 5px rgba(255,90,60,.55));}
.plot .frozen{fill:none;stroke-width:1.5;opacity:.7;stroke-dasharray:3 3;}
.plot .peak{fill:#fff;stroke:var(--live);stroke-width:2;}
.panel .block{padding-bottom:16px;margin-bottom:16px;border-bottom:1px solid var(--line);}
.panel .block:last-child{border:0;margin:0;padding:0;}
.panel h2{font-family:'Space Grotesk',sans-serif;font-size:12px;text-transform:uppercase;
  letter-spacing:.1em;color:var(--dim);margin:0 0 12px;font-weight:600;}
.field{display:block;margin-bottom:11px;}
.field-label{display:block;font-size:12px;color:var(--dim);margin-bottom:4px;}
.field select{width:100%;background:var(--bg);color:var(--ink);border:1px solid var(--line);
  border-radius:8px;padding:8px 10px;font-size:13px;font-family:inherit;cursor:pointer;}
.field select:focus-visible,.knob input:focus-visible{outline:2px solid var(--accent);outline-offset:2px;}
.knob{margin-bottom:11px;}
.knob-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;}
.knob-label{font-size:12px;color:var(--dim);}
.knob-val{font-family:'Space Grotesk',sans-serif;font-size:14px;font-weight:600;
  color:var(--ink);font-variant-numeric:tabular-nums;}
.knob input{width:100%;-webkit-appearance:none;appearance:none;height:4px;border-radius:3px;
  background:var(--line);cursor:pointer;}
.knob input::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;
  background:var(--accent);cursor:pointer;box-shadow:0 0 8px rgba(255,90,60,.6);}
.knob input::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:var(--accent);cursor:pointer;}
.hint{font-size:12px;color:var(--dim);margin:2px 0 0;font-variant-numeric:tabular-nums;}
.foot{color:var(--dim);font-size:13px;margin:18px 0 0;max-width:70ch;line-height:1.5;}
@media(prefers-reduced-motion:reduce){*{transition:none!important;}}
`;
