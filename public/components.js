// Component list of the Aerosol Setup Designer.
//
// This file must sit in the same folder as index.html. To add a component, copy a line,
// change it, save the file and reload the page in the browser. A line that cannot be read
// is left out, and the app shows a message that names it.
//
// Every entry needs:
//   id     a short name of your own, used in saved setups. Never change or reuse an id.
//   kind   one of the kinds below
//   make and model, or name
// and may have:
//   info   one or two sentences shown when the component is selected
//
// kind           further fields
// -------------  ------------------------------------------------------------------------
// 'instrument'   flow (L/min at the inlet)
// 'cpc'          flow, cutoff (50 % detection diameter in nm)
// 'dma'          sizeMin, sizeMax (nm); the aerosol flow passes through
// 'smps'         dma and cpc (names of the two parts inside), sizeMin, sizeMax (nm)
// 'psm'          flow, sizeMin, sizeMax (nm); needs a CPC on its outlet
// 'passthrough'  a device the sample passes through; optional volume (mL)
// 'conditioner'  optional cut (cut-off size in µm: larger particles are removed),
//                temp (°C, information only), volume (mL, adds residence time),
//                time (s, a set residence time in place of a volume)
// 'diluter'      ratio, and one of:
//                  needsAir: true   an ejector: clean air on its dilution port draws in a set sample flow
//                  line: true       an MFC in its dilution line sets the air; no ratio is needed
//                  bridge: true     filters part of the sample inside; flow out = flow in
//                  neither          supplies its own dilution air
// 'source'       particle-free gas; its gases are set in the app
//
// A passthrough or conditioner can have alters: true when it changes the particles in a way that
// cannot be estimated, as an oxidation flow reactor does: no number or mass concentration is then
// given for anything behind it. A DMA always counts as such.
//
// An instrument can also have inlet: 'left' | 'right' | 'top' | 'bottom' (left when not given)
// and exhaust: true for an exhaust port on the opposite side that always shows. Without it the
// exhaust port shows together with the utility ports.
//
// An instrument can have aux: ['vacuum'], aux: ['air'] or aux: ['vacuum', 'air'] for the supply
// ports it needs: external vacuum and compressed air. They are for planning the setup and never
// change the sample flow. They can be hidden in the display options of the app.
//
// Any entry drawn as a box can have icon: 'cpc', the name of an icon in icons.js. It is drawn
// on the top edge of the box. Without icon the box has none.
//
// Flows and ratios are nominal values that can be changed for each component in the app.
// Check them against the datasheet of your own unit.

globalThis.SETUP_COMPONENTS = [
  // Instruments: 2B Technologies
  { id: 'tb205', kind: 'instrument', make: '2B Technologies', model: '205 O3', flow: 1.8, info: 'Portable ozone monitor. UV absorption at 254 nm in two cells.' },
  { id: 'tb405', kind: 'instrument', make: '2B Technologies', model: '405 nm NOx', flow: 1.5, info: 'NO2, NO and NOx monitor. Direct absorption of NO2 at 405 nm; NO is first turned into NO2 with ozone.' },

  // Instruments: Acoem
  { id: 'serinus10', kind: 'instrument', make: 'Acoem', model: 'Serinus 10 O3', flow: 0.5, info: 'Ozone analyzer. Ultraviolet absorption at 254 nm.' },
  { id: 'serinus30', kind: 'instrument', make: 'Acoem', model: 'Serinus 30 CO', flow: 1, info: 'CO analyzer. Infrared absorption with gas filter correlation.' },
  { id: 'serinus40', kind: 'instrument', make: 'Acoem', model: 'Serinus 40 NOx', flow: 0.6, info: 'NO, NO2 and NOx analyzer. Chemiluminescence of NO with ozone; a heated converter turns NO2 into NO.' },
  { id: 'serinus50', kind: 'instrument', make: 'Acoem', model: 'Serinus 50 SO2', flow: 0.75, info: 'SO2 analyzer. Pulsed UV light excites SO2 and its fluorescence is measured.' },

  // Instruments: Aerodyne
  { id: 'capsssa', kind: 'instrument', make: 'Aerodyne', model: 'CAPS PMssa', flow: 0.85, icon: 'caps', info: 'Single scattering albedo monitor. Cavity attenuated phase shift gives the light extinction, an integrating sphere in the same cell the scattering.' },
  { id: 'acsm', kind: 'instrument', make: 'Aerodyne', model: 'ACSM', flow: 0.1, info: 'Aerosol chemical speciation monitor. Aerodynamic lens, vaporizer at about 600 °C, electron ionization and a mass spectrometer; non-refractory PM1 composition.' },
  { id: 'ams', kind: 'instrument', make: 'Aerodyne', model: 'AMS', flow: 0.1, info: 'Aerosol mass spectrometer. Aerodynamic lens, particle time-of-flight sizing, vaporizer at about 600 °C, electron ionization and a time-of-flight mass spectrometer.' },
  { id: 'pamofr', kind: 'passthrough', make: 'Aerodyne', model: 'PAM-OFR', volume: 13000, alters: true, icon: 'oxidation-flow-reactor', info: 'Potential aerosol mass oxidation flow reactor. UV lamps make OH radicals and ozone in a 13 L cylinder that age the sample by days to weeks in about two minutes.' },
  { id: 'capsno2', kind: 'instrument', make: 'Aerodyne', model: 'CAPS NO2', flow: 0.85, icon: 'caps', info: 'NO2 monitor. Cavity attenuated phase shift: light absorption of NO2 at 450 nm in an optical cavity, measured directly without a converter.' },

  // Instruments: Aerosol Devices
  { id: 'magic210', kind: 'cpc', make: 'Aerosol Devices', model: 'MAGIC 210-LP', flow: 0.3, cutoff: 5, icon: 'magic-cpc', info: 'Water-based condensation particle counter with moderated growth and internal water cycling, so it runs for weeks without refilling. About 5 nm for soluble particles, 10 nm for fresh soot.' },

  // Instruments: Aerosol Dynamics
  { id: 'spidermagic', kind: 'smps', make: 'Aerosol Dynamics', model: 'Spider MAGIC 810', dma: 'Spider radial DMA', cpc: 'MAGIC water CPC', flow: 0.3, sizeMin: 9.5, sizeMax: 500, icon: 'smps', info: 'Compact mobility spectrometer. A radial DMA selects particles by electrical mobility and a water-based MAGIC CPC counts them; 9.5–500 nm in 30 s. The aerosol flow is 0.2–0.3 L/min.' },

  // Instruments: AethLabs
  { id: 'ma200', kind: 'instrument', make: 'AethLabs', model: 'MA200', flow: 0.1, info: 'Portable aethalometer. Light absorption on filter tape at 5 wavelengths (375–880 nm) gives black carbon.' },
  { id: 'ma300', kind: 'instrument', make: 'AethLabs', model: 'MA300', flow: 0.1, info: 'Portable aethalometer with a larger filter tape. Light absorption at 5 wavelengths (375–880 nm) gives black carbon.' },
  { id: 'ma350', kind: 'instrument', make: 'AethLabs', model: 'MA350', flow: 0.1, info: 'Weatherproof aethalometer for outdoor use. Light absorption on filter tape at 5 wavelengths (375–880 nm) gives black carbon.' },
  { id: 'ae51', kind: 'instrument', make: 'AethLabs', model: 'AE51', flow: 0.1, info: 'Pocket aethalometer. Light absorption at 880 nm on a small filter strip gives black carbon. The flow can be set to 50, 100 or 150 mL/min.' },

  // Instruments: Airel
  { id: 'nais', kind: 'instrument', make: 'Airel', model: 'NAIS', flow: 60, info: 'Neutral cluster and air ion spectrometer. Two DMA columns with electrometer rings measure positive and negative ions of 0.8–42 nm and, with corona chargers, particles of about 2–42 nm. Each column takes 30 L/min.' },
  { id: 'ais', kind: 'instrument', make: 'Airel', model: 'AIS', flow: 60, info: 'Air ion spectrometer. Two DMA columns with electrometer rings measure positive and negative ions of 0.8–42 nm. Each column takes 30 L/min.' },

  // Instruments: Airmodus
  { id: 'a20', kind: 'cpc', make: 'Airmodus', model: 'A20 CPC', flow: 1, cutoff: 5, aux: ['vacuum'], icon: 'cpc', info: 'Condensation particle counter. Particles grow in supersaturated butanol vapour and are counted optically.' },
  { id: 'a10', kind: 'psm', make: 'Airmodus', model: 'A10 PSM', flow: 2.5, sizeMin: 1, sizeMax: 4, aux: ['vacuum', 'air'], info: 'Particle size magnifier. Diethylene glycol vapour grows particles of about 1–4 nm so that the CPC behind it can count them.' },
  { id: 'a11', kind: 'instrument', make: 'Airmodus', model: 'A11 nCNC', flow: 2.5, aux: ['vacuum', 'air'], icon: 'cpc', info: 'A10 PSM and A20 CPC as one system. Diethylene glycol first, then butanol; counts particles from about 1 nm.' },
  { id: 'a23', kind: 'cpc', make: 'Airmodus', model: 'A23 CPC', flow: 1, cutoff: 23, aux: ['vacuum'], icon: 'cpc', info: 'Condensation particle counter for vehicle exhaust after the PMP protocol: counts solid particles from 23 nm. Particles grow in supersaturated butanol vapour and are counted optically.' },
  { id: 'asmps', kind: 'smps', make: 'Airmodus', model: 'A-SMPS', dma: 'Airmodus Hauke-type DMA', cpc: 'Airmodus A20 CPC', flow: 1, sizeMin: 10, sizeMax: 800, icon: 'smps', info: 'Scanning mobility particle sizer. A neutralizer and a Hauke-type DMA select one mobility size at a time and an Airmodus CPC counts it. 10–800 nm as CEN requires, 5–1000 nm depending on the CPC.' },

  // Instruments: Alphasense
  { id: 'opcn3', kind: 'instrument', make: 'Alphasense', model: 'OPC-N3', flow: 5.5, info: 'Small optical particle counter with a fan in place of a pump, about 0.35 to 40 µm. Only a part of the total flow passes the laser.' },

  // Instruments: Artium
  { id: 'lii300', kind: 'instrument', make: 'Artium', model: 'LII 300', flow: 2, icon: 'lii-300', info: 'Laser-induced incandescence. A pulsed laser heats soot to about 4000 K; the glow gives the black carbon mass and primary particle size. Used for aircraft engine nvPM certification.' },

  // Instruments: AVL
  { id: 'avlapc', kind: 'instrument', make: 'AVL', model: 'APC 489', flow: 5, info: 'Particle counter after the PMP protocol in one unit: hot chopper diluter, evaporation tube, second diluter and a 23 nm CPC. Counts solid particles. Its diluters and VPR are not drawn separately.' },
  { id: 'mss483', kind: 'instrument', make: 'AVL', model: 'Micro Soot Sensor 483', flow: 2, aux: ['air'], icon: 'mss', info: 'Photoacoustic soot sensor. Soot heated by a modulated laser makes a sound that a microphone picks up; gives soot mass. A conditioning unit dilutes the exhaust first.' },
  { id: 'avlmovepn', kind: 'instrument', make: 'AVL', model: 'M.O.V.E PN PEMS', flow: 1.5, info: 'On-road particle number system (PN-PEMS): hot dilution, catalytic stripper and a diffusion charger that counts solid particles from 23 nm.' },

  // Instruments: Brechtel
  { id: 'mcpc1720', kind: 'cpc', make: 'Brechtel', model: 'MCPC 1720', flow: 0.36, cutoff: 7, icon: 'cpc', info: 'Mixing condensation particle counter. Sample and butanol-saturated air are mixed for a fast response.' },
  { id: 'msems', kind: 'smps', make: 'Brechtel', model: 'mSEMS 9404', dma: 'Brechtel miniature DMA', cpc: 'Brechtel MCPC 1720', flow: 0.36, sizeMin: 5, sizeMax: 375, icon: 'smps', info: 'Miniature scanning electrical mobility sizer for drones, balloons and aircraft. A small DMA and a mixing CPC; aerosol flow 0.1–0.76 L/min.' },
  { id: 'tap', kind: 'instrument', make: 'Brechtel', model: 'TAP 2901', flow: 1.7, info: 'Tricolor absorption photometer. Light transmission through a filter at 467, 528 and 652 nm gives the absorption coefficient, like the PSAP, with 8 filter spots used in turn.' },
  { id: 'pils', kind: 'instrument', make: 'Brechtel', model: 'PILS 4001', flow: 16.7, info: 'Particle-into-liquid sampler. Supersaturated steam grows the particles into droplets that an impactor collects into a liquid flow for ion chromatography or other analysis. Put denuders in front to remove gases.' },

  // Instruments: Cambustion
  { id: 'aac', kind: 'passthrough', make: 'Cambustion', model: 'AAC', icon: 'aac', info: 'Aerodynamic aerosol classifier. A rotating cylinder selects particles by aerodynamic diameter, about 25 nm to above 5 µm, without charging them.' },
  { id: 'cpma', kind: 'passthrough', make: 'Cambustion', model: 'CPMA', icon: 'cpma', info: 'Centrifugal particle mass analyzer. Rotating cylinders and an electric field select charged particles by mass.' },
  { id: 'dms500', kind: 'instrument', make: 'Cambustion', model: 'DMS500', flow: 8, info: 'Fast mobility spectrometer. Unipolar corona charger and electrometer rings at low pressure, about 5 nm–1 µm.' },

  // Instruments: Cooper Environmental
  { id: 'xact625i', kind: 'instrument', make: 'Cooper Environmental', model: 'Xact 625i', flow: 16.7, info: 'Ambient metals monitor. Particles collect on filter tape and X-ray fluorescence measures several dozen elements, typically hourly.' },

  // Instruments: Dekati
  { id: 'dlpiplus', kind: 'instrument', make: 'Dekati', model: 'DLPI+', flow: 10, info: 'Low pressure cascade impactor. 14 stages from 16 nm to 10 µm collect size-classified samples for weighing and analysis.' },
  { id: 'elpiplus', kind: 'instrument', make: 'Dekati', model: 'ELPI+', flow: 10, icon: 'elpi', info: 'Electrical low pressure impactor. Corona charger, 14-stage cascade impactor and electrometers; about 6 nm–10 µm aerodynamic. Needs a vacuum pump.' },
  { id: 'hrelpiplus', kind: 'instrument', make: 'Dekati', model: 'HR-ELPI+', flow: 10, icon: 'elpi', info: 'ELPI+ with a data inversion that gives a high-resolution size distribution. Corona charger, cascade impactor and electrometers; needs a vacuum pump.' },
  { id: 'dofr', kind: 'passthrough', make: 'Dekati', model: 'DOFR', alters: true, icon: 'oxidation-flow-reactor', info: 'Oxidation flow reactor. UV lamps make OH radicals from ozone and water vapour to age the sample and form secondary aerosol.' },
  { id: 'dekatipm10', kind: 'instrument', make: 'Dekati', model: 'PM10 impactor', flow: 10, icon: 'impactor', info: 'Three-stage impactor with cut-offs at 10, 2.5 and 1 µm and a back-up filter, for gravimetric PM. Versions for 10, 20 and 30 L/min.' },
  { id: 'mpecplus', kind: 'instrument', make: 'Dekati', model: 'MPEC+', flow: 1.8, info: 'Particle number counter for raw exhaust, on the road (PN-PEMS) or stationary. A heated line, a water separator and a switchable evaporation chamber (VPR) with a critical orifice lead to an ePNC sensor: diffusion charging and electrical detection at low pressure. Solid or total PN, 23 nm–1 µm, 1E3–1.5E7 #/cm³. Internal vacuum pump; the flow is 1.8 slpm.' },
  { id: 'dgi', kind: 'instrument', make: 'Dekati', model: 'DGI', flow: 70, info: 'Dekati gravimetric impactor for high flow: cut-offs at 2.5, 1, 0.5 and 0.2 µm and a back-up filter. Used for PM2.5 in stack gas.' },

  // Instruments: Digitel
  { id: 'dha80', kind: 'instrument', make: 'Digitel', model: 'DHA-80', flow: 500, info: 'High volume filter sampler with automatic filter change, 30 m³/h through 150 mm filters.' },

  // Instruments: DMT
  { id: 'pax', kind: 'instrument', make: 'DMT', model: 'PAX', flow: 1, icon: 'pax', info: 'Photoacoustic extinctiometer. A microphone picks up the sound of particles heated by a modulated laser for the absorption; a nephelometer gives the scattering.' },
  { id: 'sp2', kind: 'instrument', make: 'DMT', model: 'SP2', flow: 0.12, icon: 'sp2', info: 'Single particle soot photometer. A 1064 nm laser heats each particle; the incandescence gives its refractory black carbon mass.' },
  { id: 'ccn100', kind: 'instrument', make: 'DMT', model: 'CCN-100', flow: 0.5, info: 'Cloud condensation nuclei counter. A wetted column with a temperature gradient sets the water supersaturation; an optical counter counts the activated droplets.' },
  { id: 'uhsas', kind: 'instrument', make: 'DMT', model: 'UHSAS', flow: 0.05, info: 'Ultra-high sensitivity aerosol spectrometer. An intracavity laser at 1054 nm sizes single particles by scattered light, about 60–1000 nm.' },
  { id: 'wibsneo', kind: 'instrument', make: 'DMT', model: 'WIBS-NEO', flow: 0.3, info: 'Wideband integrated bioaerosol spectrometer. Sizes single particles by scattered light, about 0.5–30 µm, and finds biological ones by their UV fluorescence.' },

  // Instruments: Ecotech
  { id: 'aurora3000', kind: 'instrument', make: 'Ecotech', model: 'Aurora 3000', flow: 5, info: 'Integrating nephelometer. Measures light scattering and backscattering of the aerosol at 450, 525 and 635 nm.' },
  { id: 'aurora4000', kind: 'instrument', make: 'Ecotech', model: 'Aurora 4000', flow: 5, info: 'Polar integrating nephelometer. Scattering at 450, 525 and 635 nm over set angular sectors, giving total and backscattering.' },

  // Instruments: Environnement (now Envea)
  { id: 'ac32e', kind: 'instrument', make: 'Environnement', model: 'AC32e NOx', flow: 0.66, info: 'NO, NO2 and NOx analyzer of the e-Series. Chemiluminescence of NO with ozone; a heated converter turns NO2 into NO. About 1 L/min with the sample dryer.' },
  { id: 'af22e', kind: 'instrument', make: 'Environnement', model: 'AF22e SO2', flow: 0.33, info: 'SO2 analyzer of the e-Series. UV light excites SO2 and its fluorescence is measured.' },
  { id: 'co12e', kind: 'instrument', make: 'Environnement', model: 'CO12e CO', flow: 1, info: 'CO analyzer of the e-Series. Infrared absorption with gas filter correlation.' },
  { id: 'o342e', kind: 'instrument', make: 'Environnement', model: 'O342e O3', flow: 1, info: 'Ozone analyzer of the e-Series. UV absorption at 254 nm.' },

  // Instruments: Gasmet
  { id: 'dx4000', kind: 'instrument', make: 'Gasmet', model: 'DX4000 FTIR', flow: 4, info: 'Multi-gas analyzer for hot, wet gas. Fourier-transform infrared spectroscopy in a cell heated to 180 °C.' },

  // Instruments: Grimm
  { id: 'grimm5416', kind: 'cpc', make: 'Grimm', model: 'CPC 5416', flow: 0.3, cutoff: 4, icon: 'cpc', info: 'Condensation particle counter. Particles grow in supersaturated butanol vapour and are counted optically.' },
  { id: 'grimmldma', kind: 'dma', make: 'Grimm', model: 'Vienna L-DMA', sizeMin: 10, sizeMax: 1100, icon: 'dma', info: 'Differential mobility analyzer. Selects charged particles by electrical mobility between two cylinders; needs a neutralizer and sheath air.' },
  { id: 'grimmmdma', kind: 'dma', make: 'Grimm', model: 'Vienna M-DMA', sizeMin: 5, sizeMax: 350, icon: 'dma', info: 'Differential mobility analyzer. Selects charged particles by electrical mobility between two cylinders; needs a neutralizer and sheath air.' },
  { id: 'grimm11d', kind: 'instrument', make: 'Grimm', model: '11-D', flow: 1.2, icon: 'ops', info: 'Optical aerosol spectrometer. Sizes single particles by scattered laser light, about 0.25–35 µm in 31 channels.' },
  { id: 'grimmsmpsc', kind: 'smps', make: 'Grimm', model: 'SMPS+C', dma: 'Grimm Vienna L-DMA', cpc: 'Grimm CPC 5416', flow: 0.3, sizeMin: 10, sizeMax: 1100, icon: 'smps', info: 'Scanning mobility particle sizer. A neutralizer and a Vienna-type DMA select one mobility size at a time and a CPC counts it; the M-DMA gives 5–350 nm instead.' },
  { id: 'grimm1109', kind: 'instrument', make: 'Grimm', model: '1.109', flow: 1.2, icon: 'ops', info: 'Portable optical aerosol spectrometer. Sizes single particles by scattered laser light, about 0.25–32 µm in 31 channels.' },
  { id: 'edm180', kind: 'instrument', make: 'Grimm', model: 'EDM 180', flow: 1.2, info: 'Environmental dust monitor. Counts and sizes single particles by scattered laser light, about 0.25–32 µm, and converts the counts to PM10, PM2.5 and PM1 mass.' },

  // Instruments: Handix
  { id: 'pops', kind: 'instrument', make: 'Handix', model: 'POPS', flow: 0.18, icon: 'ops', info: 'Portable optical particle spectrometer. Sizes single particles by scattered 405 nm laser light, about 0.13–3 µm.' },

  // Instruments: Horiba
  { id: 'apna370', kind: 'instrument', make: 'Horiba', model: 'APNA-370 NOx', flow: 0.8, info: 'NO, NO2 and NOx analyzer. Chemiluminescence of NO with ozone, with cross-flow modulation between sample and reference.' },
  { id: 'apsa370', kind: 'instrument', make: 'Horiba', model: 'APSA-370 SO2', flow: 0.7, info: 'SO2 analyzer. UV light excites SO2 and its fluorescence is measured.' },
  { id: 'apoa370', kind: 'instrument', make: 'Horiba', model: 'APOA-370 O3', flow: 0.7, info: 'Ozone analyzer. UV absorption at 254 nm, with cross-flow modulation between sample and ozone-scrubbed reference air.' },
  { id: 'apma370', kind: 'instrument', make: 'Horiba', model: 'APMA-370 CO', flow: 1.5, info: 'CO analyzer. Non-dispersive infrared absorption with cross-flow modulation.' },
  { id: 'mexaspcs', kind: 'instrument', make: 'Horiba', model: 'MEXA-2100SPCS', flow: 5, info: 'Solid particle counting system after the PMP protocol in one unit: hot primary dilution, evaporation tube, secondary dilution and a 23 nm CPC. Its diluters and VPR are not drawn separately.' },

  // Instruments: Ionicon
  { id: 'ptrtof1000', kind: 'instrument', make: 'Ionicon', model: 'PTR-TOF 1000', flow: 0.1, info: 'Proton-transfer-reaction mass spectrometer. H3O+ ions made from water vapour ionize VOCs; a time-of-flight analyzer separates them.' },

  // Instruments: Leckel
  { id: 'seq4750', kind: 'instrument', make: 'Leckel', model: 'SEQ47/50', flow: 38.33, info: 'Sequential low volume filter sampler for PM10 or PM2.5, the reference method of EN 12341 at 2.3 m³/h.' },

  // Instruments: LGR
  { id: 'ugga', kind: 'instrument', make: 'LGR', model: 'UGGA CH4/CO2/H2O', flow: 0.5, info: 'Portable greenhouse gas analyzer (Los Gatos Research, now ABB). Off-axis integrated cavity output spectroscopy with a laser; internal pump.' },

  // Instruments: LI-COR
  { id: 'li850', kind: 'instrument', make: 'LI-COR', model: 'LI-850 CO2/H2O', flow: 0.75, info: 'CO2 and H2O analyzer. Non-dispersive infrared absorption.' },
  { id: 'li7810', kind: 'instrument', make: 'LI-COR', model: 'LI-7810 CH4/CO2/H2O', flow: 0.25, info: 'CH4, CO2 and H2O trace gas analyzer. Laser absorption in an optical cavity (OF-CEAS).' },

  // Instruments: Magee
  { id: 'ae33', kind: 'instrument', make: 'Magee', model: 'AE33', flow: 5, icon: 'aethalometer', info: 'Aethalometer. Light absorption of particles collected on filter tape at 7 wavelengths (370–950 nm) gives black carbon; two spots correct for filter loading.' },
  { id: 'ae36', kind: 'instrument', make: 'Magee', model: 'AE36', flow: 5, icon: 'aethalometer', info: 'Aethalometer. Light absorption of particles collected on filter tape at several wavelengths gives black carbon; two spots correct for filter loading.' },
  { id: 'ae36s', kind: 'instrument', make: 'Magee', model: 'AE36s', flow: 5, icon: 'aethalometer', info: 'Aethalometer. Light absorption of particles collected on filter tape at 9 wavelengths (340–950 nm) gives black carbon; two spots correct for filter loading.' },
  { id: 'ae31', kind: 'instrument', make: 'Magee', model: 'AE31', flow: 4, icon: 'aethalometer', info: 'Older aethalometer. Light absorption of particles on filter tape at 7 wavelengths (370–950 nm) gives black carbon; one spot, so filter loading must be corrected afterwards.' },

  // Instruments: Met One
  { id: 'bam1020', kind: 'instrument', make: 'Met One', model: 'BAM 1020', flow: 16.67, info: 'Beta attenuation monitor. The loss of beta radiation from a C-14 source through loaded filter tape gives hourly PM mass.' },

  // Instruments: Metrohm
  { id: 'marga', kind: 'instrument', make: 'Metrohm', model: 'MARGA', flow: 16.67, info: 'Monitor for aerosols and gases in ambient air. A wet rotating denuder collects soluble gases and a steam-jet collector the particles; ion chromatography gives NH3, HNO3, HCl, SO2 and the matching particulate ions hourly.' },

  // Instruments: MIRO Analytical
  { id: 'miromga', kind: 'instrument', make: 'MIRO', model: 'MGA', flow: 1, aux: ['vacuum'], info: 'Multi-compound gas analyzer (MGA3, MGA5, MGA10). Quantum cascade lasers measure mid-infrared absorption in one multipass cell; the gases depend on the model. 0.5–1.5 L/min at 1 Hz, about 15 L/min with the 10 Hz option.' },

  // Instruments: Naneos
  { id: 'partector', kind: 'instrument', make: 'Naneos', model: 'Partector', flow: 0.5, icon: 'partector', info: 'First-generation Partector. Diffusion charger that measures the current induced by charged particles; gives lung-deposited surface area (LDSA), accurate for about 20–400 nm. No working liquid.' },
  { id: 'partector2', kind: 'instrument', make: 'Naneos', model: 'Partector 2', flow: 0.5, icon: 'partector', info: 'Diffusion charger. Measures the current induced by charged particles; gives lung-deposited surface area, number and mean size. No working liquid.' },

  // Instruments: Palas
  { id: 'fidas200', kind: 'instrument', make: 'Palas', model: 'Fidas 200', flow: 4.8, icon: 'ops', info: 'Optical aerosol spectrometer. Sizes single particles by scattered white LED light, about 0.18–18 µm; reports PM fractions.' },
  { id: 'welas', kind: 'instrument', make: 'Palas', model: 'Promo 2000 welas', flow: 5, icon: 'ops', info: 'Optical particle spectrometer, common in filter testing. White light scattered by single particles at 90° gives their size; the range depends on the welas sensor, for example 2300.' },

  // Instruments: Pegasor
  { id: 'ppsm', kind: 'instrument', make: 'Pegasor', model: 'PPS-M', flow: 6, aux: ['air'], info: 'Diffusion charger for exhaust. Clean compressed air drives an ejector that draws the sample past a corona charger; the current carried away by the charged particles gives number and mass. No dilution needed.' },

  // Instruments: Picarro
  { id: 'g2401', kind: 'instrument', make: 'Picarro', model: 'G2401 CO2/CO/CH4/H2O', flow: 0.4, info: 'CO2, CO, CH4 and H2O analyzer. Cavity ring-down laser spectroscopy.' },
  { id: 'g2508', kind: 'instrument', make: 'Picarro', model: 'G2508 N2O/CH4/CO2/NH3/H2O', flow: 0.25, info: 'N2O, CH4, CO2, NH3 and H2O analyzer, often used with soil flux chambers. Cavity ring-down laser spectroscopy.' },
  { id: 'g2301', kind: 'instrument', make: 'Picarro', model: 'G2301 CO2/CH4/H2O', flow: 0.4, info: 'CO2, CH4 and H2O analyzer. Cavity ring-down laser spectroscopy.' },

  // Instruments: Plantower
  { id: 'pms5003', kind: 'instrument', make: 'Plantower', model: 'PMS5003', flow: 0.1, info: 'Low-cost optical particle sensor with a fan; counts particles above 0.3 µm and estimates PM1, PM2.5 and PM10. The fan flow is not controlled.' },

  // Instruments: PurpleAir
  { id: 'purpleair', kind: 'instrument', make: 'PurpleAir', model: 'PA-II', flow: 0.2, info: 'Low-cost outdoor PM monitor with two Plantower PMS5003 sensors; gives PM1, PM2.5 and PM10. Fans draw the air, so the flow is not controlled.' },

  // Instruments: Radiance Research
  { id: 'psap', kind: 'instrument', make: 'Radiance Research', model: 'PSAP', flow: 1, info: 'Particle soot absorption photometer. The change in light transmission through a filter at 1 or 3 wavelengths (467, 530, 660 nm) gives the absorption coefficient.' },

  // Instruments: Sensirion
  { id: 'sps30', kind: 'instrument', make: 'Sensirion', model: 'SPS30', flow: 0.1, info: 'Low-cost optical particle sensor with a fan; gives PM1, PM2.5, PM4 and PM10 mass. The fan flow is not controlled.' },

  // Instruments: Sunset Laboratory
  { id: 'sunsetocec', kind: 'instrument', make: 'Sunset Laboratory', model: 'OC/EC analyzer', flow: 8, info: 'Semi-continuous OC/EC analyzer. Particles collect on a quartz filter, which is then heated in helium and in oxygen; thermal-optical analysis splits the carbon into organic and elemental carbon. Hourly cycle.' },

  // Instruments: Teledyne
  { id: 't640', kind: 'instrument', make: 'Teledyne', model: 'T640', flow: 5, info: 'Optical aerosol spectrometer. Sizes single particles by scattered LED light and converts the counts to PM2.5 and PM10 mass.' },
  { id: 't200', kind: 'instrument', make: 'Teledyne', model: 'T200 NOx', flow: 0.5, info: 'NO, NO2 and NOx analyzer. Chemiluminescence of NO with ozone; a heated converter turns NO2 into NO.' },
  { id: 't100', kind: 'instrument', make: 'Teledyne', model: 'T100 SO2', flow: 0.65, info: 'SO2 analyzer. UV light excites SO2 and its fluorescence is measured.' },
  { id: 't300', kind: 'instrument', make: 'Teledyne', model: 'T300 CO', flow: 0.8, info: 'CO analyzer. Infrared absorption with gas filter correlation.' },
  { id: 't400', kind: 'instrument', make: 'Teledyne', model: 'T400 O3', flow: 0.8, info: 'Ozone analyzer. UV absorption at 254 nm, compared with ozone-scrubbed reference air.' },
  { id: 't500u', kind: 'instrument', make: 'Teledyne', model: 'T500U NO2', flow: 0.9, info: 'Trace NO2 analyzer. Cavity attenuated phase shift: light absorption of NO2 at 450 nm in an optical cavity, measured directly without a converter.' },

  // Instruments: Testo
  { id: 'discmini', kind: 'instrument', make: 'Testo', model: 'DiSCmini', flow: 1, info: 'Diffusion size classifier. Unipolar charger with a diffusion stage and a filter stage; gives number and mean size, about 10–300 nm.' },
  { id: 'testo350', kind: 'instrument', make: 'Testo', model: '350 flue gas', flow: 1, info: 'Portable flue gas analyzer. Electrochemical cells for O2, CO, NO, NO2 and SO2; infrared sensor for CO2.' },
  { id: 'nanomet3', kind: 'instrument', make: 'Testo', model: 'NanoMet3', flow: 4, info: 'On-road particle number system (PN-PEMS): rotating disk diluter, evaporation tube at up to 300 °C and a diffusion size classifier for number and mean size. 4 L/min raw gas, 1 L/min to the sensor.' },

  // Instruments: Thermo
  { id: 'partisol2025i', kind: 'instrument', make: 'Thermo', model: 'Partisol 2025i', flow: 16.67, info: 'Sequential filter sampler for PM10 or PM2.5 at 16.7 L/min, with automatic filter change.' },
  { id: 'maap', kind: 'instrument', make: 'Thermo', model: 'MAAP 5012', flow: 16.67, info: 'Multi-angle absorption photometer. Light transmitted and scattered back from a loaded filter at 637 nm gives black carbon.' },
  { id: 'teom1405', kind: 'instrument', make: 'Thermo', model: 'TEOM 1405', flow: 16.67, icon: 'teom', info: 'Tapered element oscillating microbalance. Particles collect on a filter on a vibrating element; the frequency drop gives the mass.' },
  { id: 'thermo42i', kind: 'instrument', make: 'Thermo', model: '42i NOx', flow: 0.6, info: 'NO, NO2 and NOx analyzer. Chemiluminescence of NO with ozone; a heated converter turns NO2 into NO.' },
  { id: 'thermo43i', kind: 'instrument', make: 'Thermo', model: '43i SO2', flow: 0.5, info: 'SO2 analyzer. Pulsed UV light excites SO2 and its fluorescence is measured.' },
  { id: 'thermo48i', kind: 'instrument', make: 'Thermo', model: '48i CO', flow: 1, info: 'CO analyzer. Infrared absorption with gas filter correlation.' },
  { id: 'thermo49i', kind: 'instrument', make: 'Thermo', model: '49i O3', flow: 1.5, info: 'Ozone analyzer. UV absorption at 254 nm in two cells, one with ozone-scrubbed reference air.' },
  { id: 'thermo410i', kind: 'instrument', make: 'Thermo', model: '410i CO2', flow: 1, info: 'CO2 analyzer. Non-dispersive infrared absorption.' },
  { id: 'thermo17i', kind: 'instrument', make: 'Thermo', model: '17i NH3', flow: 0.6, info: 'Ammonia analyzer. Chemiluminescence: two converters turn NH3 and NO2 into NO, and NH3 is the difference between the channels.' },

  // Instruments: TOFWERK
  { id: 'vocus', kind: 'instrument', make: 'TOFWERK', model: 'Vocus PTR-TOF', flow: 0.1, info: 'Proton-transfer-reaction mass spectrometer. H3O+ ions made from water vapour ionize VOCs; a time-of-flight analyzer separates them. Measures gases, not particles.' },

  // Instruments: TSI
  { id: 'tsi3750', kind: 'cpc', make: 'TSI', model: 'CPC 3750', flow: 1, cutoff: 7, icon: 'cpc', info: 'Condensation particle counter. Particles grow in supersaturated butanol vapour and are counted optically.' },
  { id: 'tsi3752', kind: 'cpc', make: 'TSI', model: 'CPC 3752', flow: 1.5, cutoff: 4, icon: 'cpc', info: 'Condensation particle counter. Particles grow in supersaturated butanol vapour and are counted optically.' },
  { id: 'tsi3756', kind: 'cpc', make: 'TSI', model: 'UCPC 3756', flow: 1.5, cutoff: 2.5, icon: 'cpc', info: 'Ultrafine condensation particle counter. Working liquid butanol; counts optically after condensational growth.' },
  { id: 'tsi3772', kind: 'cpc', make: 'TSI', model: 'CPC 3772', flow: 1, cutoff: 10, icon: 'cpc', info: 'Condensation particle counter. Particles grow in supersaturated butanol vapour and are counted optically.' },
  { id: 'tsi3775', kind: 'cpc', make: 'TSI', model: 'CPC 3775', flow: 0.3, cutoff: 4, icon: 'cpc', info: 'Condensation particle counter. Particles grow in supersaturated butanol vapour and are counted optically.' },
  { id: 'tsi3776', kind: 'cpc', make: 'TSI', model: 'UCPC 3776', flow: 1.5, cutoff: 2.5, icon: 'cpc', info: 'Ultrafine condensation particle counter. Working liquid butanol; sheath air focuses the sample for a low cut-off.' },
  { id: 'tsi3789', kind: 'cpc', make: 'TSI', model: 'WCPC 3789', flow: 0.6, cutoff: 2.2, icon: 'cpc', info: 'Water-based condensation particle counter. Working liquid distilled water; counts optically after condensational growth.' },
  { id: 'tsi3938', kind: 'smps', make: 'TSI', model: 'SMPS 3938', dma: 'TSI 3081A Long DMA', cpc: 'TSI CPC 3750', sizeMin: 10, sizeMax: 800, icon: 'smps', info: 'Scanning mobility particle sizer. A neutralizer and DMA select one mobility size at a time and a CPC counts it; a voltage scan gives the size distribution.' },
  { id: 'tsi3081a', kind: 'dma', make: 'TSI', model: '3081A Long DMA', sizeMin: 10, sizeMax: 1000, icon: 'dma', info: 'Differential mobility analyzer. Selects charged particles by electrical mobility between two cylinders; needs a neutralizer and sheath air.' },
  { id: 'tsi3085a', kind: 'dma', make: 'TSI', model: '3085A Nano DMA', sizeMin: 2, sizeMax: 150, icon: 'nano-dma', info: 'Differential mobility analyzer. Selects charged particles by electrical mobility between two cylinders; needs a neutralizer and sheath air.' },
  { id: 'tsi3086', kind: 'dma', make: 'TSI', model: '3086 1 nm DMA', sizeMin: 1, sizeMax: 50, icon: 'nano-dma', info: 'Differential mobility analyzer. Selects charged particles by electrical mobility between two cylinders; needs a neutralizer and sheath air.' },
  { id: 'tsi3910', kind: 'instrument', make: 'TSI', model: 'NanoScan 3910', flow: 0.75, info: 'Portable mobility sizer. Unipolar charger, radial DMA and an isopropanol CPC.' },
  { id: 'tsi3321', kind: 'instrument', make: 'TSI', model: 'APS 3321', flow: 5, icon: 'aps', info: 'Aerodynamic particle sizer. Times each particle between two laser beams in an accelerating flow; aerodynamic diameter about 0.5–20 µm.' },
  { id: 'tsi3330', kind: 'instrument', make: 'TSI', model: 'OPS 3330', flow: 1, icon: 'ops', info: 'Optical particle sizer. Sizes single particles by scattered laser light, about 0.3–10 µm.' },
  { id: 'tsi3090', kind: 'instrument', make: 'TSI', model: 'EEPS 3090', flow: 10, info: 'Fast mobility spectrometer for engine exhaust. Unipolar corona charger and a column of electrometer rings, about 5.6–560 nm at 10 Hz.' },
  { id: 'tsi3091', kind: 'instrument', make: 'TSI', model: 'FMPS 3091', flow: 10, info: 'Fast mobility spectrometer. Unipolar corona charger and a column of electrometer rings, about 5.6–560 nm at 1 Hz.' },
  { id: 'tsi8533', kind: 'instrument', make: 'TSI', model: 'DustTrak DRX 8533', flow: 3, icon: 'drx', info: 'Light-scattering photometer with single-particle sizing. Gives PM1, PM2.5, PM4 and PM10 mass at the same time.' },
  { id: 'tsi8530', kind: 'instrument', make: 'TSI', model: 'DustTrak II 8530', flow: 3, info: 'Aerosol photometer. Light scattered at 90° by the particle cloud gives the mass concentration, behind an impactor for the size fraction.' },
  { id: 'tsi3783', kind: 'cpc', make: 'TSI', model: 'EPC 3783', flow: 0.6, cutoff: 7, icon: 'cpc', info: 'Water-based condensation particle counter for ambient monitoring. The inlet takes 0.6 or 3 L/min.' },
  { id: 'tsi3007', kind: 'cpc', make: 'TSI', model: 'CPC 3007', flow: 0.7, cutoff: 10, icon: 'cpc-2', info: 'Hand-held condensation particle counter. Working liquid isopropanol; about 10 nm to above 1 µm.' },
  { id: 'tsi3068b', kind: 'instrument', make: 'TSI', model: 'Electrometer 3068B', flow: 1, icon: 'fcae', info: 'Aerosol electrometer. A Faraday cup collects the particles and the current of their charges is measured. The flow can be set from 0.3 to 10 L/min.' },
  { id: 'moudi110', kind: 'instrument', make: 'TSI', model: 'MOUDI 110', flow: 30, icon: 'moudi', info: 'Micro-orifice uniform deposit impactor. Rotating stages collect size-classified samples for weighing and chemical analysis.' },
  { id: 'tsi3010', kind: 'cpc', make: 'TSI', model: 'CPC 3010', flow: 1, cutoff: 10, aux: ['vacuum'], icon: 'cpc', info: 'Condensation particle counter, older model. Particles grow in supersaturated butanol vapour and are counted optically. Needs an external vacuum pump.' },
  { id: 'tsi3025a', kind: 'cpc', make: 'TSI', model: 'UCPC 3025A', flow: 1.5, cutoff: 3, icon: 'cpc', info: 'Ultrafine condensation particle counter, older model. Working liquid butanol; sheath air keeps the sample in the centre of the condenser. 1.5 L/min in high-flow mode, 0.3 L/min in low-flow mode.' },
  { id: 'tsi3787', kind: 'cpc', make: 'TSI', model: 'WCPC 3787', flow: 0.6, cutoff: 5, icon: 'cpc', info: 'Water-based condensation particle counter. Working liquid distilled water; 0.6 L/min, or 1.5 L/min in high-flow mode.' },
  { id: 'tsi3788', kind: 'cpc', make: 'TSI', model: 'WCPC 3788', flow: 0.6, cutoff: 2.5, icon: 'cpc', info: 'Ultrafine water-based condensation particle counter. Working liquid distilled water; 0.6 L/min, or 1.5 L/min in high-flow mode.' },
  { id: 'tsi3790a', kind: 'cpc', make: 'TSI', model: 'CPC 3790A', flow: 1, cutoff: 23, icon: 'cpc', info: 'Condensation particle counter for engine exhaust after the PMP protocol: counts particles from 23 nm. Working liquid butanol.' },
  { id: 'tsi3340a', kind: 'instrument', make: 'TSI', model: 'LAS 3340A', flow: 0.05, info: 'Laser aerosol spectrometer. An intracavity laser sizes single particles by scattered light, from about 90 nm to 1 µm.' },
  { id: 'tsi3563', kind: 'instrument', make: 'TSI', model: 'Nephelometer 3563', flow: 30, info: 'Integrating nephelometer, older model. Total and back scattering at 450, 550 and 700 nm.' },
  { id: 'nanomoudi', kind: 'instrument', make: 'TSI', model: 'NanoMOUDI 125', flow: 10, icon: 'moudi', info: 'Micro-orifice impactor down to 10 nm. 13 rotating stages collect size-classified samples for weighing and chemical analysis.' },

  // Instruments without a make
  { id: 'gopam', kind: 'passthrough', name: 'GO:PAM', volume: 7200, alters: true, icon: 'oxidation-flow-reactor', info: 'Gothenburg potential aerosol mass oxidation flow reactor: a quartz tube, 100 cm long and 9.6 cm wide, with UV lamps that make OH radicals and ozone to age the sample. Residence time about 35 s at its usual flow.' },

  // Conditioning
  { id: 'silicadryer', kind: 'conditioner', name: 'Diffusion dryer', icon: 'dryer-3', info: 'Dries the sample by diffusion of water vapour through a mesh tube into silica gel. Small particles are lost by diffusion.' },
  { id: 'nafion', kind: 'conditioner', name: 'Nafion dryer', icon: 'dryer', info: 'Dries the sample through a Nafion membrane tube; water vapour passes to a dry purge flow outside the membrane.' },
  { id: 'cooler', kind: 'conditioner', name: 'Gas cooler', temp: 4, info: 'Cools the sample to condense water and takes the condensate out. Soluble gases can be lost in the water.' },
  { id: 'humidifier', kind: 'conditioner', name: 'Humidifier', info: 'Adds water vapour to the flow, for example through a Nafion or Gore-Tex membrane tube in water.' },
  { id: 'neutralizer', kind: 'conditioner', name: 'Neutralizer', icon: 'neutralizer', info: 'Brings particles to a known bipolar charge distribution with ions from a radioactive source (Kr-85, Am-241, Ni-63) or soft X-rays.' },
  { id: 'pm10inlet', kind: 'conditioner', name: 'PM10 inlet', cut: 10, info: 'Sampling head that removes particles above 10 µm at its design flow, commonly 16.7 L/min.' },
  { id: 'cyclone', kind: 'conditioner', name: 'Cyclone', cut: 2.5, icon: 'cyclone', info: 'Removes particles larger than its cut-off size by swirling the flow. The cut-off depends on the flow.' },
  { id: 'pm1cyclone', kind: 'conditioner', name: 'PM1 cyclone', cut: 1, icon: 'cyclone', info: 'Cyclone with a cut-off near 1 µm at its design flow.' },
  { id: 'impactor', kind: 'conditioner', name: 'Impactor', cut: 1, icon: 'impactor', info: 'Removes particles larger than its cut-off size on a plate behind a nozzle. The cut-off depends on the flow.' },
  { id: 'heatedline', kind: 'conditioner', name: 'Heated line', temp: 180, info: 'Sampling line held above the dew point of the sample so that water and vapours do not condense on the way.' },
  { id: 'evaptube', kind: 'conditioner', name: 'Evaporation tube', temp: 350, info: 'Heated tube that evaporates volatile particles after a first hot dilution; the second dilution keeps the vapours from condensing again.' },
  { id: 'thermodenuder', kind: 'conditioner', name: 'Thermodenuder', temp: 250, info: 'Heats the sample to evaporate volatile material; activated carbon then adsorbs the vapours.' },
  { id: 'catstripper', kind: 'conditioner', name: 'Catalytic stripper', temp: 350, icon: 'catalytic-stripper', info: 'Heated oxidation catalyst that removes volatile and semi-volatile material, leaving the solid particles.' },
  { id: 'denuder', kind: 'conditioner', name: 'Gas denuder', info: 'Removes gases while particles pass: the gas molecules diffuse to a coated or activated carbon wall, the particles are too slow to reach it.' },
  { id: 'ofr', kind: 'conditioner', name: 'Oxidation flow reactor', volume: 13000, alters: true, icon: 'oxidation-flow-reactor', info: 'Oxidation flow reactor. UV lamps make OH radicals and ozone that age the sample by days in a few minutes. The volume sets the residence time.' },
  { id: 'mixer', kind: 'conditioner', name: 'Static mixer', icon: 'static-mixer', info: 'Fixed vanes that mix two flows across the tube. Coarse particles can be lost on the vanes.' },
  { id: 'restube', kind: 'conditioner', name: 'Residence time tube', time: 10, info: 'A tube or chamber that holds the sample for a set time, for example to let a reaction or evaporation finish. It adds the set residence time, whatever the flow.' },
  { id: 'buffer', kind: 'conditioner', name: 'Buffer volume', volume: 1000, info: 'Empty volume that damps fast concentration and pressure changes. It adds residence time.' },

  // Diluters
  { id: 'porous', kind: 'diluter', name: 'Porous tube diluter (PTD)', line: true, info: 'Dilution air enters through the porous wall of the sample tube, which keeps particles and vapours away from the wall. An MFC in the dilution line sets the air flow; the ratio is the flow out divided by the sample flow.' },
  { id: 'rotdisk', kind: 'diluter', name: 'Rotating disk diluter', ratio: 100, info: 'Cavities in a rotating disk carry small portions of the sample into clean air. The speed of the disk sets the ratio. It supplies its own dilution air.' },
  { id: 'fps4000', kind: 'diluter', name: 'Dekati FPS-4000', ratio: 30, needsAir: true, info: 'Fine particle sampler for hot exhaust: a perforated tube diluter followed by an ejector diluter. Needs pressurized clean air.' },
  { id: 'ediluter', kind: 'diluter', name: 'Dekati eDiluter Pro', ratio: 100, needsAir: true, info: 'Two-stage diluter for exhaust and other concentrated aerosols with its own flow control. Needs pressurized clean air.' },
  { id: 'deed', kind: 'diluter', name: 'Dekati DEED', ratio: 100, needsAir: true, info: 'Engine exhaust diluter after the PMP method: a hot ejector diluter, an evaporation chamber and a second ejector diluter. Needs pressurized clean air.' },
  { id: 'vkl10', kind: 'diluter', name: 'Palas VKL 10', ratio: 10, needsAir: true, info: 'Ejector diluter with a fixed factor of 10. Stages can be put in series. Needs particle-free compressed air.' },
  { id: 'vkl100', kind: 'diluter', name: 'Palas VKL 100', ratio: 100, needsAir: true, info: 'Ejector diluter with a fixed factor of 100. Needs particle-free compressed air.' },
  { id: 'tsi3302a', kind: 'diluter', name: 'TSI 3302A diluter', ratio: 100, bridge: true, info: 'Diluter for the APS. A capillary passes a small part of the sample and the rest goes through HEPA filters and rejoins it: 100 to 1, or 20 to 1 with the other capillary.' },
  { id: 'dil554', kind: 'diluter', name: 'Topas DIL 554', ratio: 10, bridge: true, info: 'Static diluter 1:10 for particle counters at 28.3 L/min. Part of the sample is filtered and mixed back; no dilution air is needed.' },
  { id: 'dil550', kind: 'diluter', name: 'Topas DIL 550', ratio: 100, bridge: true, info: 'Static diluter 1:100 for particle counters at 28.3 L/min. Part of the sample is filtered and mixed back; no dilution air is needed.' },

  // Particle-free gas sources
  { id: 'zeroair', kind: 'source', name: 'Zero air generator', info: 'Makes particle-free air and scrubs trace gases such as NOx, SO2, O3, CO and hydrocarbons from it. Most units do not remove CO2: set it here if it matters.' },
  { id: 'synair', kind: 'source', name: 'Synthetic air', info: 'Nitrogen and oxygen mixed from cylinders. No particles, and no trace gases such as CO2 unless they are set here.' },
];
