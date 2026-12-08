// ---------------------------------------------------------------------------
// sim/clock.js — the D-Day clock
//
// Real time 06:00 → 20:00 (docs/RESEARCH.md §12). The sim starts at 05:35 with
// the naval bombardment, H-Hour 06:30, and runs to dusk. Time compression is
// adjustable (1×…64×) and the whole schedule is data-driven so the tactical
// table can jump to any phase.
// ---------------------------------------------------------------------------
export const DDAY_START = 5 * 3600 + 35 * 60; // 05:35
export const DDAY_END = 20 * 3600;            // 20:00
export const H_HOUR = 6 * 3600 + 30 * 60;     // 06:30

export function clockToSeconds(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 3600 + m * 60;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600) % 24;
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatClockLong(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600) % 24;
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/**
 * Convert a clock time to the sun's elevation for lighting. D-Day Normandy
 * sunrise was 05:58; we model a simple arc from that to a 21:30 sunset.
 */
export function sunAt(seconds) {
  const t = (seconds - DDAY_START) / (DDAY_END - DDAY_START); // 0..1
  const dayT = Math.min(1, Math.max(0, (seconds - 5 * 3600) / (21.5 * 3600 - 5 * 3600)));
  // arc: 0.0 at dawn, 1.0 at 13:20, back to 0 at sunset
  const elev = Math.sin(Math.PI * dayT) * 0.95;
  const azim = -0.55 + dayT * 0.85; // rotation from east to west
  return {
    elevation: elev,
    azimuth: azim,
    t,
    // sun strength multipliers used by the renderer
    sun: 0.12 + elev * 0.95,
    ambient: 0.35 + elev * 0.45,
    fog: 0.85 - elev * 0.32,
    isNight: elev < 0.06,
  };
}

/** The historical event schedule. Each fires once when the clock passes it. */
export const SCHEDULE = [
  { t: '04:30', id: 'transit', title: 'Assault group on the transit line', side: 'all',
    text: 'Force O turns onto the final run-in. 5 000 vessels, 34 000 men in the first three waves.' },
  { t: '05:35', id: 'prep', title: 'Naval bombardment opens', side: 'all',
    text: 'Battleships and cruisers open on the bluffs. Forty minutes of preparation — the guns mostly hit inland.' },
  { t: '05:50', id: 'bombing', title: 'Ninth Air Force bombing run', side: 'all',
    text: 'B-26 Marauders attack the bluffs. Bombs fall long; the strongpoints survive. Cloud and smoke limited the runs.' },
  { t: '05:58', id: 'sunrise', title: 'Sunrise', side: 'all', text: 'Sunrise over the Channel, 05:58.' },
  { t: '06:00', id: 'dd-launch', title: '741st DD tanks launched at 6 000 yd', side: 'us',
    text: 'Twenty-nine DD Shermans enter a 3–4 ft swell. The screens are tearing.' },
  { t: '06:12', id: 'dd-losses', title: '27 of 29 DD tanks sink', side: 'us',
    text: 'Two swim ashore. Three more come in dry on an LCT whose ramp was broken. The eastern armour is gone.' },
  { t: '06:20', id: 'run-in', title: 'First wave run-in', side: 'all',
    text: 'Higgins boats in three waves of eight. Artillery starts to fall among the boats at 1 000 yd.' },
  { t: '06:25', id: 'first-fire', title: 'First German fire', side: 'de',
    text: 'WN-62 opens. Mortars register on the water. Men begin to drown under their kit.' },
  { t: '06:30', id: 'h-hour', title: 'H-HOUR', side: 'all',
    text: 'Boats touch down. The ramps drop into 1 m of water. A/116 in the first boat on Dog Green loses two-thirds of its men in minutes.' },
  { t: '06:35', id: 'engineers', title: 'Engineers land', side: 'us',
    text: 'Special Engineer Task Force starts on the obstacle lanes, under fire, with the tide coming in behind them.' },
  { t: '06:45', id: 'broach', title: 'Craft broaching on obstacles', side: 'all',
    text: 'Boats impaled on hedgehogs and Belgian gates; coxswains beaching in the wrong sectors by up to 800 m.' },
  { t: '07:00', id: 'registers', title: '352nd Division registers the landings', side: 'de',
    text: 'The German corps staff begins to understand the size of the landing. Reserve release is requested.' },
  { t: '07:15', id: 'pinned', title: 'First wave pinned on the shingle', side: 'us',
    text: 'The survivors of the first wave lie behind the shingle bank. No radios, no officers, no heavy weapons ashore. This is the low point of the day.' },
  { t: '07:35', id: 'wneast', title: 'Fox Green penetrated', side: 'us',
    text: '3/726 reports 100–200 Americans through the wire at Fox Green. WN-62 is being attacked from the rear.' },
  { t: '08:00', id: 'naval-return', title: 'Destroyers close the beach', side: 'us',
    text: 'Destroyers come in to 1 000 yd and engage bunkers over open sights. This is what turns the beach.' },
  { t: '08:25', id: 'wn62', title: 'WN-62 falls to G/16', side: 'us',
    text: 'Streczyk\'s group breaches the wire and the strongpoint collapses. The E-3 draw is open.' },
  { t: '09:00', id: 'wn60', title: 'WN-60 silenced (Fox Red)', side: 'us',
    text: 'The Fox Red strongpoint is cleared, opening F-1 for follow-up troops.' },
  { t: '09:20', id: 'barrage2', title: 'Second naval barrage (28 min)', side: 'us',
    text: 'Huebner orders the fleet to fire again, accepting the risk of short rounds on his own men.' },
  { t: '09:50', id: 'destroyers', title: 'Destroyers at 1 000 yd', side: 'us',
    text: 'Point-blank fire on casemate embrasures. Several destroyers ground their bows.' },
  { t: '10:15', id: 'wn62guns', title: '75 mm guns at WN-62 destroyed', side: 'us',
    text: 'The casemate battery is knocked out by direct naval fire. The bluffs are being cleared trench by trench.' },
  { t: '10:30', id: 'tide', title: 'Tide closes the obstacle lanes', side: 'all',
    text: 'Six gaps are open. The water is over the obstacles; further clearance is impossible until the next low water.' },
  { t: '11:00', id: 'highwater', title: 'High water', side: 'all', text: 'High tide at 11:00. The beach narrows to half its width.' },
  { t: '11:45', id: 'followup', title: 'Follow-up waves', side: 'us',
    text: '18th Infantry and the 2nd Bn of the 116th land on a beach that is now open but still under fire.' },
  { t: '12:00', id: 'houtteville', title: 'Houtteville battery runs short', side: 'de',
    text: 'The 105 mm battery, five kilometres inland, is down to single-gun salvoes. The observer on the bluff can do nothing about the ammunition.' },
  { t: '13:00', id: 'exit-e3', title: 'E-3 exit open for vehicles', side: 'us',
    text: 'Colleville draw is trafficable. The first tanks move inland — 8 hours after H-Hour.' },
  { t: '15:26', id: 'counterattack', title: 'Colleville counter-attack fails', side: 'de',
    text: 'Grenadier Regiment 916\'s counter-attack breaks on the forward slope. The 352nd\'s only real chance is gone.' },
  { t: '17:10', id: 'st-laurent', title: 'St-Laurent-sur-Mer taken', side: 'us',
    text: 'The village falls. The beachhead is now 2 km deep in places.' },
  { t: '19:40', id: 'dusk', title: 'German dusk barrage', side: 'de',
    text: 'The last German artillery effort of the day falls on the beach as the light goes.' },
  { t: '20:00', id: 'end', title: 'Dusk, 6 June 1944', side: 'all',
    text: 'The beachhead holds. Some 2 400–3 000 Americans are casualties on Omaha; roughly 1 000 are dead.' },
];

export class DDayClock {
  constructor(seconds = DDAY_START) {
    this.t = seconds;
    this.speed = 1;          // sim seconds per real second
    this.paused = false;
    this.fired = new Set();
    this.listeners = [];
    this._acc = 0;
    this.scheduleIndex = 0;
  }

  onEvent(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((f) => f !== fn); }; }
  onTick(fn) { this.listeners.push((ev, clock) => { if (ev === 'tick') fn(clock); }); }

  setSpeed(s) { this.speed = s; }
  jumpTo(seconds) {
    this.t = Math.max(DDAY_START, seconds);
    this.fired.clear();
    for (const e of SCHEDULE) if (clockToSeconds(e.t) <= this.t) this.fired.add(e.id);
    this._emit('jump', { t: this.t });
  }

  update(dtReal) {
    if (this.paused) return;
    const prev = this.t;
    this.t += dtReal * this.speed;
    // fire schedule entries in order
    for (const e of SCHEDULE) {
      const at = clockToSeconds(e.t);
      if (!this.fired.has(e.id) && prev < at && this.t >= at) {
        this.fired.add(e.id);
        this._emit('event', e);
      }
    }
    this._emit('tick', this);
    if (this.t >= DDAY_END) { this.t = DDAY_END; this.paused = true; this._emit('end', this); }
  }

  _emit(type, data) { for (const f of this.listeners) f(type, data, this); }
}

export const CLOCK = { fmt: formatClock, fmtLong: formatClockLong, H_HOUR };
