# Aerosol Setup Designer

A browser app for drawing an aerosol or gas sampling setup and checking it before it is built. You place inlets, tubing, diluters, conditioners and instruments on a canvas and connect them. The app then calculates:

- the flow in every tube, and whether the flows can be met at all;
- velocity, Reynolds number, residence time and pressure drop per tube;
- the dilution, the expected particle and gas concentrations, and the sample age at each instrument;
- particle losses in the tubing for the particle sizes you choose.

It also exports the drawing (SVG, PNG) and the tubing and instrument tables (CSV).

Nothing is installed and nothing is sent anywhere. A setup is kept in the file you save it to. The browser keeps three things on your own computer: a copy of unsaved work until you save it, the components you added yourself ("My components"), and a note that the guide was shown. Clearing the browser data for the app removes them.

## Contents

- [Running the app](#running-the-app)
- [Saving your work](#saving-your-work)
- [Adding an instrument or another component](#adding-an-instrument-or-another-component)
- [How the results are calculated](#how-the-results-are-calculated)
- [Limits and open points](#limits-and-open-points)
- [Sources](#sources)
- [Development](#development)
- [License](#license)
- [Contact](#contact)

## Running the app

The app is a folder with two files that must stay together, an optional icon file, license files, and a folder for setups:

| File | What it is |
|---|---|
| `index.html` | The app. Open it with a double-click. |
| `components.js` | The list of instruments, conditioners, diluters and gas sources. You can edit it. |
| `icons.js`, `ICONS_LICENSE.txt` | Instrument icons and their license notice (MIT). Optional: without them the app works the same, without icons. |
| `setups/` | A folder for your setup files, with `example.json` in it. Optional: setups can be saved anywhere. |
| `LICENSE.txt`, `THIRD_PARTY_LICENSES.txt` | The license of the app and of the libraries built into `index.html`. Keep them in the folder when you share the app. |

Use a current version of Chrome or Edge to get autosave. Firefox and Safari run the app too, but they can only save by downloading a copy (see below).

Adding `?example` to the address shows a demo setup. Adding `?theme=publication` starts in the black-and-white drawing style.

**Getting started.** The first time the app opens in a browser, a short guide walks through the screen. It highlights each part of the screen, such as the component list, the canvas and the properties panel, and says what to do there. The **?** button at the top right opens the guide again. The app remembers in the browser that the guide was shown.

## Saving your work

The app starts with an empty setup every time. Use the buttons in the toolbar:

- **Open** loads a setup file.
- **Save** (Ctrl+S) writes the setup to its file. The first time, it asks where to put it.
- **Save as** writes it to another file and continues there.

The toolbar shows the file name and whether there are unsaved changes.

**The setups folder.** The package has a `setups` folder beside `index.html` as the place to keep setup files. A web page is not allowed to tell the browser which folder to show, so the first time you save or open you have to go to that folder yourself. After that, Chrome and Edge open the file dialog in the folder you used last, and Save as starts in the folder of the current file.

**Autosave.** In Chrome and Edge the app can write to the file you chose. With the Autosave box ticked, every change is written about two seconds after it is made. Autosave switches on when you save a setup to a file or open one and allow the browser to edit it. Things to know:

- Autosave overwrites the file. To try something out on a colleague's setup, use Save as first.
- After the page is reloaded the app no longer knows the file. Open it again; the browser asks once more for permission to edit it.
- If a write fails, autosave switches itself off and the app says so.

**Without autosave** (box not ticked, or a browser that cannot write to files) the app shows a reminder every five minutes while there are unsaved changes. In these browsers Save and Save as download the setup as a new file each time. A web page cannot overwrite a file in Firefox or Safari. To replace the old file from Firefox, switch on "Always ask you where to save files" in the Firefox settings: Save then opens a file dialog in which you pick the old file and confirm.

**Unsaved work is kept in the browser.** A second after each change the app stores a copy of a setup with unsaved changes in the browser. If the page is reloaded, closed or fails, the app offers to restore that copy the next time it starts. The copy is removed when the setup is saved. Every open tab has a copy of its own, so setups in two tabs do not affect each other. If the app cannot draw a setup, it shows a page with buttons to download the setup and to undo the last change, instead of a blank page.

Whatever the browser, it asks for confirmation before the page is closed or reloaded with unsaved changes, and the app asks before New, Open or Example replace a setup with unsaved changes.

**Setup files are portable.** A saved setup carries the definition of every component it uses. It opens correctly for a colleague whose `components.js` is older or missing.

## Adding an instrument or another component

There are two ways:

- **My components** — your own list, made in the app and kept in your browser. It works everywhere, also when the app runs on a website. Nobody else sees it.
- **`components.js`** — the list that comes with the app. Edit it when you have the app as a folder and want to change the list for everyone who uses that folder. On a website only the owner of the site can change it.

### My components

"+ Custom instrument…" at the bottom of the component list makes an instrument. With "Keep in My components" ticked it is offered in every setup you make in this browser. Without the tick it is saved in the current setup only. A setup carries a copy of the components it uses, so removing one from My components does not change saved setups.

The list is in this one browser. Clearing the browser data removes it, and another browser or computer does not have it. **Export** writes it to `my-components.json`, as a backup or for a colleague. **Import** adds the components of such a file; one with the same `id` replaces yours.

The dialog makes instruments and CPCs. For another kind, such as a diluter or a DMA, write the entry in an exported file and import it. The fields are those of `components.js` below, but the file is JSON: field names and texts stand in double quotes, and there is no comma after the last entry.

```json
[
  {"id": "acme-dil20", "kind": "diluter", "name": "Acme diluter", "ratio": 20, "needsAir": true}
]
```

### components.js

Open `components.js` in a text editor. Copy a line that resembles what you want, change it, save, and reload the page in the browser. A new instrument looks like this:

```js
  { id: 'acme9', kind: 'instrument', make: 'Acme', model: 'Sniffer 9', flow: 2.5, info: 'Optical particle counter, 0.3–10 µm.' },
```

Every entry needs an `id`, a `kind`, and either `make` and `model` or a single `name`. `info` is optional text shown when the component is selected.

- The `id` is what saved setups refer to. Choose a short one of your own, and never change or reuse it.
- Text goes between single quotes. Write an apostrophe inside a text as `\'`.
- Each entry ends with a comma.

| `kind` | Further fields | Example |
|---|---|---|
| `instrument` | `flow` (L/min at the inlet) | `{ id: 'x1', kind: 'instrument', make: 'Acme', model: 'OPC 1', flow: 1.2 }` |
| `cpc` | `flow`, `cutoff` (50 % detection diameter, nm) | `{ id: 'x2', kind: 'cpc', make: 'Acme', model: 'CPC 2', flow: 1.0, cutoff: 7 }` |
| `dma` | `sizeMin`, `sizeMax` (nm). The aerosol flow passes through. | `{ id: 'x3', kind: 'dma', make: 'Acme', model: 'DMA 3', sizeMin: 10, sizeMax: 1000 }` |
| `smps` | `dma`, `cpc` (names of the two parts inside), `sizeMin`, `sizeMax` (nm) | `{ id: 'x4', kind: 'smps', make: 'Acme', model: 'SMPS 4', dma: 'TSI 3081A Long DMA', cpc: 'TSI CPC 3750', sizeMin: 10, sizeMax: 800 }` |
| `psm` | `flow`, `sizeMin`, `sizeMax` (nm). Needs a CPC on its outlet. | `{ id: 'x5', kind: 'psm', make: 'Acme', model: 'PSM 5', flow: 2.5, sizeMin: 1, sizeMax: 4 }` |
| `passthrough` | A device the sample passes through. Optional `volume` (mL). | `{ id: 'x6', kind: 'passthrough', make: 'Acme', model: 'Reactor 6' }` |
| `conditioner` | Optional `cut` (cut-off size in µm), `temp` (°C, information only), `volume` (mL), or `time` (s, a set residence time in place of a volume) | `{ id: 'x7', kind: 'conditioner', name: 'PM4 cyclone', cut: 4 }` |
| `diluter` | `ratio`, and `needsAir: true` or `bridge: true` or neither; or `line: true` without a ratio (see below) | `{ id: 'x8', kind: 'diluter', name: 'Acme diluter', ratio: 20, needsAir: true }` |
| `source` | Particle-free gas. Its gases are set in the app. | `{ id: 'x9', kind: 'source', name: 'Scrubbed air' }` |

For a diluter:

- `needsAir: true` — an ejector diluter: clean air on its dilution port, through a critical orifice inside or from an MFC, draws in a set sample flow. It has an excess port.
- `line: true` — an MFC in its dilution line sets the air flow (porous tube diluter). The sample flow is the flow out minus the dilution air, and the ratio follows from the flows. No `ratio` is needed.
- `bridge: true` — it filters part of the sample inside and mixes it back. No dilution air; the flow out equals the flow in.
- neither — it supplies its own dilution air, so the flow out is the ratio times the flow in.

A `passthrough` or `conditioner` can have `alters: true` when it changes the particles in a way that cannot be estimated, as an oxidation flow reactor does. No number or mass concentration is then given for anything behind it. A `dma` always counts as such.

An instrument can also have `inlet: 'top'` (or `'right'`, `'bottom'`; the inlet is on the left when not given) and `exhaust: true` for an exhaust port on the opposite side that always shows. Without it, the exhaust port shows together with the utility ports.

Any entry drawn as a box (instruments, CPCs, DMAs, SMPS, PSMs, passthroughs, conditioners) can show an icon from `icons.js`. The icon sits on the middle of the top edge of the box, half outside, and the box is 20 px taller to make room for it. Which component gets which icon is set in the icon project (see "License" below), and `icons.js` carries these matches. An entry that is not matched there can name an icon itself, such as `icon: 'cpc-2'`; an entry with neither has none. A name that `icons.js` does not have gives a message over the drawing, and the box shows without an icon. In the app, the Icon menu of a placed component picks another icon or none, and "Instrument icons" in the display options hides them all. With **B/W** ticked they are drawn in grays.

An instrument can have `aux: ['vacuum']`, `aux: ['air']` or `aux: ['vacuum', 'air']` for the supply ports it needs: external vacuum and compressed air. See "Utility ports and lines" below.

**If something is wrong** the app still starts. The faulty entry is left out and a message over the drawing names it, for example `components.js: entry "acme9" needs a number for "flow"`. If the whole list is gone (the message says `components.js was not found` or `does not hold a list`), the file is missing or has a typing error that breaks all of it, such as a missing quote or bracket. Undo the last edit.

**From the app.** When the app is opened from a folder, the "+ Custom instrument…" dialog also shows the matching line for `components.js`, ready to copy.

The basic parts (inlet, outlet, splitter, valves, filter, MFC, pump, clean air, gas cylinder, O3 generator, the four generic diluters) have their own symbol or flow rule and are defined in the source code, in `src/library/builtin.ts`.

## How the results are calculated

All formulas are in SI units unless a unit is given. The code that implements them is in `src/solver/losses.ts` (particles and pressure) and `src/solver/solve.ts` (flows, mixing, time).

### Conditions and constants

Everything is calculated for air at 20 °C and 101.3 kPa, and for spherical particles of unit density. One diameter is used for all mechanisms, so mobility and aerodynamic diameter are the same.

| Quantity           | Symbol | Value                |
| ------------------ | ------ | -------------------- |
| Temperature        | T      | 293.15 K             |
| Air viscosity      | μ      | 1.81 × 10⁻⁵ Pa s     |
| Air density        | ρ      | 1.204 kg/m³          |
| Mean free path     | λ      | 66.5 nm              |
| Particle density   | ρp     | 1000 kg/m³           |
| Boltzmann constant | k      | 1.380649 × 10⁻²³ J/K |
| Gravity            | g      | 9.81 m/s²            |

Flows are volume flows in L/min at these conditions. In the formulas, Q is the flow in m³/s (L/min divided by 60 000), d the inner diameter of the tube, L its length and dp the particle diameter.

### Flows

The flow in every tube is one unknown. Each component adds linear equations:

| Component                                         | Equation                                                                                                                                                                               |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instrument, PSM                                   | flow into the inlet = its set flow                                                                                                                                                     |
| MFC, critical orifice                             | flow in = flow out = its set flow. A set point in SLPM or SCCM is converted: L/min = SLPM × 293.15 / (273.15 + standard temperature in °C); SCCM = SLPM / 1000                         |
| Pump                                              | flow in = flow out; equal to its set flow only when "fixed" is on                                                                                                                      |
| Splitter, flow splitter                           | what enters = what leaves                                                                                                                                                              |
| DMA, conditioner, flow meter, open valve, filter  | flow in = flow out                                                                                                                                                                     |
| Closed valve; the unselected leg of a 3-way valve | flow = 0                                                                                                                                                                               |
| Diluter with a fixed ratio                        | flow out = ratio × sample flow in                                                                                                                                                      |
| Diluter with a fixed dilution air flow            | dilution air = its set flow                                                                                                                                                            |
| T diluter                                         | sample in + dilution air in = flow out                                                                                                                                                 |
| Bridge diluter                                    | flow in = flow out                                                                                                                                                                     |
| Ejector diluter                                   | sample flow in = its set flow; dilution air = its set flow (critical orifice inside) or what the MFC in its line gives; excess = sample + dilution air − what is taken from the outlet |
| Outlet with a set flow                            | flow in = its set flow                                                                                                                                                                 |
| Inlet, outlet, clean gas source, text box         | none: they take or give whatever the rest requires                                                                                                                                     |

The equations are solved together. Two outcomes are reported as warnings:

- **Flow conflict**: an equation contradicts the ones before it, for example two MFCs in series with different set points. The warning names the component.
- **Undetermined flow**: nothing fixes the flow in a tube, for example an instrument fed from two inlets through a splitter.

**Outlet and excess flow.** A line from an inlet to an outlet carries more aerosol than the instruments take, and nothing in the drawing says how much. The app marks such tubes "excess" and shows their direction. It solves the setup twice, with 10 000 and 20 000 L/min into each outlet that nothing else fixes, and reports only what is the same in both: the instrument flows and, where no dilution air joins the excess line, the dilution and concentrations. Velocity, time and losses of the excess tubes and of everything behind them are not given. Set a flow on the outlet to get them. An outlet on an instrument exhaust or behind an MFC carries that flow.

**Ejector diluter.** The dilution air, about 40 L/min through a critical orifice inside, makes a low pressure that draws in a fixed sample flow, about 5 L/min. Both flows are set on the diluter, so the tubing in front of it is calculated from them. The outlet is an open source: the instruments behind it take what they need, and the rest leaves through the excess port. With a tube on the excess port the app gives its flow; without one the excess leaves unseen. The app warns when more is taken than the diluter delivers. The dilution port needs clean air; the app warns when nothing is connected.

The dilution ratio of an ejector is calibrated from concentrations, so with the critical orifice the ratio set on the diluter is used and the two flows do not change it. With "MFC in its line" the MFC sets the dilution air and the ratio is (sample + dilution air) / sample.

**Utility ports and lines.** Vacuum and compressed air ports of an instrument are open ends apart from its sample flow: a line on them never changes the sample flow. Such a line carries the flow set for the port on the instrument, or what the rest of the line requires, or nothing. A tube drawn from such a port is marked as a utility line; any tube or component can be marked in its properties. "Utility ports, lines and parts" in the display options hides them all for the publication drawing; the flows stay the same.

**Text boxes.** A text can have a box with an edge, a background and connection points. The connection points are open ends like an inlet without set concentrations: air from a text box counts as sample air. A text box can also be set to act as an inlet, with concentrations like the Inlet component, or as an outlet, with an optional flow like the Outlet component: a box named "Engine" is then the emission source of the setup. Set to pass-through, a box is a part in a line: what enters it leaves it, unchanged, as through a splitter.

An unconnected side of a valve or filter, and an unconnected inlet of a flow splitter, are open to ambient air. An outlet of a flow splitter without a tube is plugged. A flow splitter outlet whose flow nothing else fixes takes the same flow as the first outlet.

A splitter or flow splitter that joins two or more lines and divides them into two or more gets a warning: the air is not mixed where it splits, so the lines behind it get unequal dilution. The values shown assume perfect mixing. Join the lines first, mix them with a static mixer or a mixing length, then split. Two branches of the same sample that meet again give no warning. A pass-through text box gives no warning either, because it can stand for a chamber that mixes.

### Velocity, volume and residence time

```
U = Q / (π d² / 4)          mean velocity
V = π d² L / 4              inner volume
t = L / U                   residence time in the tube
```

### Reynolds number

```
Re = 4 ρ Q / (π μ d)
```

The flow is called laminar up to Re = 2300, transitional up to 4000, and turbulent above. The loss and pressure formulas use the laminar form up to 2300 and the turbulent form above; there is no separate treatment of the transition range.

### Dilution and expected concentrations

Every quantity that mixes is carried through the setup in the direction of the flow. At each component the outgoing value is the flow-weighted mean of what enters, including air that enters from outside the drawing:

```
C_out = (Σ Q_i C_i + Q_outside C_outside) / (Σ Q_i + Q_outside)
```

- **Sample fraction.** Air from an inlet counts as 1. Air from a clean gas source, air that passed a HEPA filter, and the dilution air a diluter supplies itself count as 0. The **total dilution** shown is 1 / sample fraction.
- **Ejector diluter with its critical orifice.** C_out = C_sample / ratio + C_air × (1 − 1 / ratio), with the ratio set on it. C_air is 0 for particles in clean air.
- **Bridge diluter.** It multiplies the sample fraction, and the particle concentrations, by 1 / ratio without changing the flow.
- **Number and mass concentration.** They start from the values set on each inlet and mix in the same way. A filter sets them to 0. Behind a DMA or an oxidation flow reactor they are unknown, also after mixing with other air: a DMA lets one size pass and a reactor forms new particle mass, by amounts that cannot be estimated. The dilution, gases, sample age and losses are still calculated there.
- **Gases.** They start from the values set on inlets and clean gas sources. A gas that a clean gas source does not list is 0 there; a gas that an inlet does not list is unknown. Filters and bridge diluters do not change gases. A gas is identified by its name including the unit, such as `CO2 (ppm)`: an inlet and a gas cylinder mix as one gas only when both use exactly that name.
- **O3 generator.** The air that leaves it has the ozone concentration set on it, whatever entered.
- **Recirculation.** Concentrations inside a loop are not calculated; the app warns.

Every inlet counts as sample air, whatever concentrations are set on it. Use a clean gas source for particle-free air.

### Time from the inlet

The age of the sample air is carried as (sample fraction × age), which mixes like a concentration, so clean dilution air does not make the sample look younger. Along the way:

- each tube adds its own residence time t = L / U;
- each component with an internal volume V adds V / Q, with Q the flow through it;
- a residence time tube adds its set time, whatever the flow;
- a tube that carries only clean air adds nothing and does not need a length.

The time at an instrument is unknown as long as a tube on the way has no length.

### Particle properties

```
Kn  = 2 λ / dp
Cc  = 1 + Kn (1.257 + 0.4 exp(−1.1 / Kn))      slip correction
D   = k T Cc / (3 π μ dp)                      diffusion coefficient
τ   = ρp dp² Cc / (18 μ)                       relaxation time
vts = τ g                                      settling velocity
Stk = τ U / d                                  Stokes number, with the tube diameter
```

### Diffusion to the wall

Laminar flow (Re ≤ 2300), Gormley and Kennedy (1949) in the form given by Hinds (1999):

```
m = D L / Q
P = 1 − 5.5 m^(2/3) + 3.77 m                          for m < 0.009
P = 0.819 exp(−11.5 m) + 0.0975 exp(−70.1 m)          otherwise
```

Turbulent flow (Re > 2300), with the Sherwood number correlation of Friedlander:

```
Sc  = μ / (ρ D)
Sh  = 0.0118 Re^(7/8) Sc^(1/3)
v_d = Sh D / d                      deposition velocity
P   = exp(−π d L v_d / Q)
```

### Settling

For a horizontal tube with a parabolic flow profile (Fuchs 1964):

```
ε = 3 L vts / (4 d U)
κ = ε^(1/3)
P = 1 − (2/π) (2 ε √(1 − κ²) − κ √(1 − κ²) + arcsin κ)      for ε < 1
P = 0                                                        for ε ≥ 1
```

Every tube is treated as horizontal, also in turbulent flow. A vertical tube loses less.

### Bends

Each tube has a field "90° bends". It is the number of bends in the real tube; the corners of the drawn line do not count. Half a bend is 45°. With n bends the total angle is θ = n π / 2 (in radians).

Laminar flow (Re ≤ 2300), the fit to the data of Pui et al. (1987):

```
P = (1 + (Stk / 0.171)^(0.452 Stk / 0.171 + 2.242))^(−2 θ / π)
```

Turbulent flow (Re > 2300), Pui et al. (1987):

```
P = exp(−2.823 Stk θ)
```

Both hold for smooth bends whose radius is 5 to 30 tube radii. A sharp elbow fitting loses more.

Bend losses are inertial. For particles of 1 µm and below they are close to zero at the flows of most instruments, so the default sizes (10, 100, 1000 nm) usually show no effect. Add a coarse size to see it.

### Tee side branch

At a Splitter, the incoming tube with the largest flow is taken as where the air comes from. An outgoing tube on the opposite port continues straight and has no loss. An outgoing tube on any other port turns, and gets one extra 90° bend, calculated with the velocity and diameter of that outgoing tube. The particles are assumed to divide between the outlets in proportion to the flows.

### Contraction

When an outgoing tube at a Splitter is narrower than the main incoming tube, Muyshondt et al. (1996):

```
x = Stk (1 − A_o / A_i) = Stk (1 − (d_o / d_i)²)
P = 1 − 1 / (1 + (x / (3.14 exp(−0.0185 θc)))^(−1.24))
```

with θc the contraction half-angle in degrees. The app takes θc = 90°, an abrupt step, which is the worst case of the correlation, and takes the Stokes number in the narrow tube. The correlation is given for 0.001 ≤ x ≤ 100 and 12° ≤ θc ≤ 90°. A step to a wider tube has no loss in the app.

### Penetration of a tube and at an instrument

The penetration of one tube is the product of the four factors above: diffusion, settling, bends (its own and the tee branch), and the contraction where it starts. It needs the tube length.

For each particle size, "what is left of the sample's particles" is carried through the setup like a concentration, multiplied by the penetration of each tube it passes. The penetration shown at an instrument is that value divided by the sample fraction, so dilution does not count as a loss.

A cyclone, impactor or PM inlet is a sharp cut: every size at or above its cut-off is removed completely, smaller sizes pass unchanged.

The particle sizes are set in the Setup panel (nothing selected), up to six of them.

### Pressure

Pressure drop over a tube, with the air taken as incompressible:

```
ΔP = 128 μ L Q / (π d⁴)                                  Re ≤ 2300   (Hagen–Poiseuille)
ΔP = f (L / d) ρ U² / 2,   f = 0.316 Re^(−0.25)          Re > 2300   (Darcy–Weisbach, Blasius smooth pipe)
```

The pressure at the end of a tube is given relative to ambient. It is built up along the flow:

- air enters the setup at ambient pressure, at inlets and at unconnected sides of valves, filters and flow splitters;
- each tube lowers it by its ΔP;
- components have no pressure drop of their own;
- where lines meet, the lowest pressure of the incoming lines is used. The flows are set by the instruments and not by the pressures, so two paths to the same point can give different values;
- behind a clean gas source, an MFC, a critical orifice, a pump, a PSM or a diluter, the pressure is unknown, because that component sets it. Bridge diluters and T diluters are the exception: they pass the pressure on.

Two warnings follow from it:

- an instrument that samples more than 5 kPa below ambient reads concentrations low by about ΔP / 101.3 kPa;
- a tube that loses more than 10 kPa is outside what the incompressible calculation, and the flow and loss results that rest on ambient conditions, can describe.

## Limits and open points

Not included in the calculations:

- losses at the inlet itself (aspiration and transmission of a sampling probe);
- losses in enlargements, valves and other fittings, and in the conditioners, diluters and instruments themselves;
- electrostatic losses in non-conductive tubing such as PTFE or Tygon;
- thermophoresis, coagulation, evaporation and condensation;
- humidity: dryers and humidifiers are boxes the flow passes through;
- pressure drops of filters, dryers, cyclones and other components;
- the effect of the lower pressure on flows and particle properties.

Assumed, and not confirmed against the original papers:

- **Contraction.** The source used gives the formula without saying which velocity and diameter define its Stokes number. The app uses the narrow tube. If the original uses the wide tube, the app overestimates this loss.
- **Bend angle.** The source used says the angle in the laminar bend formula is in degrees. The app uses radians, because only then does a 90° bend give the exponent −1 that the formula is built for.
- **Turbulent diffusion.** The code names Friedlander (1977) for the Sherwood number; the source used gives the same expression as Friedlander and Johnstone (1957).

Instrument flows and diluter ratios are nominal values. Several are not confirmed; see the table under Sources. Check them against the datasheet of your own unit. They can be changed for each component in the app.

## Sources

### Literature behind the formulas

Only von der Weiden et al. (2009) was read directly for this work (its pages 482–485). The other works are cited as that paper and the code comments give them, and their journal details below were written from memory: check them before citing.

- Blasius, H. (1913). Das Ähnlichkeitsgesetz bei Reibungsvorgängen in Flüssigkeiten. Forschungsheft 131, VDI. *(turbulent friction factor)*
- Friedlander, S. K. (1977). Smoke, Dust and Haze. Wiley. *(turbulent diffusion)*
- Friedlander, S. K., and Johnstone, H. F. (1957). Deposition of suspended particles from turbulent gas streams. Industrial & Engineering Chemistry 49, 1151–1156. *(turbulent diffusion)*
- Fuchs, N. A. (1964). The Mechanics of Aerosols. Pergamon. *(settling in a horizontal tube)*
- Gormley, P. G., and Kennedy, M. (1949). Diffusion from a stream flowing through a cylindrical tube. Proceedings of the Royal Irish Academy 52A, 163–169. *(laminar diffusion)*
- Hinds, W. C. (1999). Aerosol Technology, 2nd edition. Wiley. *(slip correction, diffusion, form of the Gormley–Kennedy equations)*
- Kulkarni, P., Baron, P. A., and Willeke, K. (eds.) (2011). Aerosol Measurement, 3rd edition. Wiley. *(sampling and transport chapter; not consulted directly)*
- Muyshondt, A., McFarland, A. R., and Anand, N. K. (1996). Deposition of aerosol particles in contraction fittings. Aerosol Science and Technology 24, 205–216. *(contraction)*
- Pui, D. Y. H., Romay-Novas, F., and Liu, B. Y. H. (1987). Experimental study of particle deposition in bends of circular cross section. Aerosol Science and Technology 7, 301–315. *(bends)*
- von der Weiden, S.-L., Drewnick, F., and Borrmann, S. (2009). Particle Loss Calculator – a new software tool for the assessment of the performance of aerosol inlet systems. Atmospheric Measurement Techniques 2, 479–494. <https://amt.copernicus.org/articles/2/479/2009> *(bend, contraction, settling and diffusion equations as used here)*

### Web pages used

Formulas:

- [Particle Loss Calculator, von der Weiden et al. 2009 (article page)](https://amt.copernicus.org/articles/2/479/2009) and its [PDF](https://amt.copernicus.org/articles/2/479/2009/amt-2-479-2009.pdf)
- [EGUsphere preprint 2024-1242](https://egusphere.copernicus.org/preprints/2024/egusphere-2024-1242/egusphere-2024-1242.pdf) — notes that several definitions of the Stokes number are in use for bends

Instruments:

- [TSI Environmental Particle Counter 3783](https://tsi.com/environmental-particle-counter-3783) and its [brochure](https://apellaser.ro/wp-content/uploads/2023/12/Brochure-Environmental-Particle-Counter-3783.pdf)
- [TSI Aerosol Electrometer 3068B](https://tsi.com/aerosol-electrometer-3068b) and its [brochure](https://apellaser.ro/wp-content/uploads/2023/12/Brochure-Aerosol-Electrometer-3068B.pdf)
- [TSI/MSP impactor selection guide](https://tsi.com/getmedia/47860864-019f-4d38-a62f-843de6e4ff7a/MSP_aerosol_selection_guide_impactors_non-pharma-US_web.pdf?ext=.pdf)
- [Review that gives MOUDI inlet flows](https://informahealthcare.com/doi/abs/10.1080/02786826.2017.1388498)
- [Aerodyne CAPS PMssa datasheet](https://aerodyne.com/wp-content/uploads/CAPS_PMssa.pdf)
- [Brechtel MCPC 1720 listing](https://www.environmental-expert.com/products/mixing-condensation-particle-counter-mcpc-589442) and the [NOAA description of the MCPC 1710](https://gml.noaa.gov/aero/instrumentation/cnc_desc.html)
- [Cambustion AAC product page](https://cambustion.com/products/aac) and [brochure](https://www.cambustion.com/files/1763563318-cambustion-aac-brochure.pdf)
- [Dekati DLPI+ (Acoem page)](https://www.acoem.com/australasia/mbxy)
- [Dekati MPEC+ product page](https://dekati.com/products/dekati-mpec/) and [brochure](https://dekati.com/wp-content/uploads/dekati_mpec_brochure-2.pdf)
- [Alphasense OPC-N3 listing](https://www.environmental-expert.com/products/alphasense-model-opc-n3-particle-monitor-797446) and [Alphasense OPC page](https://www.alphasense.com/products/view-by-target-gas/optical-particle-counters---opc)
- [Serinus 10 brochure](https://www.environmental-expert.com/downloads/ozone-analyzer-ozone-monitor-equipment-brochure-450163)
- [Serinus 30 spec sheet](https://metone.com/wp-content/uploads/2024/09/ACOEM-Ecotech-Serinus-30-specsheet-20240920.pdf)
- [Thermo Partisol 2000i datasheet](https://documents.thermofisher.com/TFS-Assets/CAD/Datasheets/partisol-2000i-air-sampler-ds1534.pdf)
- [Leckel SEQ47/50 datasheet](https://hrdina-kubo.flox.cz/files/produkty/monitorovaci--systemy/mereni-kvality-ovzdusi/odberove-zariadenia/pdf/seq47-50-cd---sequential-sampler-with-cooler-en.pdf)

Diluters and conditioners:

- [TSI 3302A diluter datasheet](https://tsi.com/getmedia/f14faabf-4409-4e84-b9b3-e61f79fa9432/3302A-Diluter_US_1930094_RevD_web.pdf?ext=.pdf)
- [Palas VKL 10 manual](https://manualshive.com/en/manual/palas/vkl-10/747663?page=14) and [Palas DC 10000 note](https://www.reinraum.de/en/news/palas-dc-10000-ip-large-dilution-spectrum-with-only-one-equipment.html)
- [Topas DIL 550 catalog](https://pdf.directindustry.com/pdf/topas-gmbh/dil-550-dilution-system-aerosols/66984-970926.html) and [Topas DIL 554](https://topas-gmbh.de/en/produkte/dil-554)
- [Dekati engine exhaust diluter (DEED) listing](https://www.environmental-expert.com/products/engine-exhaust-diluter-631873)
- [testo NanoMet manual, on the MD19-3E rotating disk diluter](https://www.manualslib.com/manual/1514204/Testo-Cu-2.html?page=21)
- [Catalytic stripper listing](https://www.environmental-expert.com/products/catalytic-stripper-1009337)

### Status of the library values

Checked against one of the pages above:

| Component | Value in the library | What the source says |
|---|---|---|
| TSI EPC 3783 | 0.6 L/min, cut-off 7 nm | inlet 0.6 or 3 L/min; 7 nm |
| TSI Electrometer 3068B | 1 L/min | adjustable 0.3–10 L/min |
| Aerodyne CAPS PMssa | 0.85 L/min | 0.85 L/min |
| Brechtel MCPC 1720 | 0.36 L/min | 0.36 L/min (reseller listing) |
| Cambustion AAC | pass-through | 25 nm to above 5 µm; flow set by the instrument behind |
| Dekati DLPI+ | 10 L/min | 14 stages, 16 nm–10 µm; about 10 L/min |
| Dekati MPEC+ | 1.8 L/min | sample flow 1.8 slpm; 23 nm–1.0 µm; internal vacuum pump |
| Alphasense OPC-N3 | 5.5 L/min | 5.5 L/min in total, 0.28 L/min through the laser |
| Acoem Serinus 10 | 0.5 L/min | 0.5 L/min (0.75 optional) |
| Acoem Serinus 30 | 1.0 L/min | about 1 L/min |
| Palas VKL 10 | ratio 10 | factor 10, stages can be put in series |
| Topas DIL 554 / DIL 550 | ratio 10 / 100 | 1:10 / 1:100 at 28.3 L/min |
| TSI 3302A diluter | ratio 100 | 100:1, or 20:1 with another capillary |

Entered from memory, not confirmed:

| Component | Value in the library |
|---|---|
| TSI CPC 3007 | 0.7 L/min, cut-off 10 nm |
| TSI DustTrak II 8530 | 3.0 L/min |
| TSI MOUDI 110 | 30 L/min |
| DMT PAX | 1.0 L/min |
| Leckel SEQ47/50 | 38.33 L/min (2.3 m³/h) |
| Digitel DHA-80 | 500 L/min (30 m³/h) |
| Thermo Partisol 2025i | 16.67 L/min |
| Brechtel MCPC 1720 | cut-off 7 nm |
| Dekati FPS-4000 | ratio 30 |
| Dekati eDiluter Pro | ratio 100 |
| Dekati DEED | ratio 100 |
| Palas VKL 100 | ratio 100 |
| Rotating disk diluter | ratio 100, supplies its own dilution air |
| Palas VKL 10 / VKL 100 | need compressed clean air on the dilution port |
| Topas DIL 554 / DIL 550 | work without dilution air (flow out = flow in) |

All other instruments were in the library before this review. Their flows are nominal values that have not been checked against datasheets here.

## Development

Requires Node.js.

```
npm install      once
npm run dev      development server with live reload
npm test         unit tests
npm run build    type check, then build into dist/
```

`dist/` then holds `index.html`, with all code and styles inside it, and `components.js`, `icons.js`, the `setups` folder and the license files, copied from `public/`. Share the whole folder.

`public/THIRD_PARTY_LICENSES.txt` lists the libraries that the build puts into `index.html`. Update it when you add a runtime dependency or upgrade one. `public/LICENSE.txt` is a copy of `LICENSE`.

Source layout:

| Path | Contents |
|---|---|
| `public/components.js` | The component list that users edit |
| `public/icons.js` | Instrument icons and which component shows which, written by `npm run icons` from `aerosol-icon-project/` (`scripts/build-icons.ts`, `src/library/iconSvg.ts`) |
| `src/library/catalog.ts` | Turns a `components.js` entry into a component type; reports bad entries |
| `src/library/mine.ts` | "My components": the user's own entries in the browser, export and import |
| `src/library/builtin.ts` | The basic parts, default tubing materials, the empty setup |
| `src/library/example.ts` | The demo setup |
| `src/model/types.ts` | Data model of a setup: components, tubes, materials, notes |
| `src/model/geometry.ts` | Port positions and tube routing |
| `src/solver/solve.ts` | Flow equations, mixing, time, pressure along the setup, warnings |
| `src/solver/linear.ts` | Solver for the flow equations; attributes conflicts to components |
| `src/solver/losses.ts` | Particle properties, penetration formulas, pressure drop |
| `src/store.ts` | App state, undo history, reading and preparing setup files |
| `src/io/file.ts` | Opening and writing files the user chooses |
| `src/io/recovery.ts` | Copies of unsaved work in the browser, one for each tab |
| `src/io/export.ts`, `src/io/csv.ts` | Drawing and table exports |
| `src/ui/` | Canvas, component list, inspector, tubing table, dialogs |

Tests are in the `*.test.ts` files beside the code. They load `public/components.js`, so a broken entry there fails the test run.

A setup file is JSON: the `Project` type in `src/model/types.ts`. Version 1 files (tube length in metres) are converted when opened.

## License

The app is released under the MIT license: see [LICENSE](LICENSE). It is provided as is, without warranty. The flows, size ranges and other values in `components.js` are nominal; check them against the datasheet of your own unit.

`index.html` includes React, React DOM, Scheduler and Zustand, all under the MIT license. Their license texts are in `THIRD_PARTY_LICENSES.txt`.

The instrument icons in `icons.js` come from the [Aerosol icon project](https://github.com/tsipkens/aerosol-icon-project) ([doi:10.5281/zenodo.22691988](https://doi.org/10.5281/zenodo.22691988)) and are under the MIT license: see `ICONS_LICENSE.txt` and the icon project's `LICENSE`. 

To update the icons, put the icon project in the `aerosol-icon-project` folder (it is not kept in git) and run `npm run icons`, which writes `public/icons.js`.

The round **i** button in the top right corner of the app shows the same information.

Product and company names in the component list are trademarks of their owners. They are used only to name the instruments. This project is not affiliated with or endorsed by any of these companies.

## Contact

Questions, bug reports and ideas for improvement: aerosolsetup@pm.me
