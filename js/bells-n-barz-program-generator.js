/* =========================================================================
   BELLE'S N' BARZ — BUILD A PROGRAM (Coach > Programs)
   Makes a program in the Training Manual's own format from what a client
   has to train with: pick the equipment, days a week, goal and session
   length, and it lays out each day as
     Warm-up (Pulse, Mobilize, Activate, Core, Potentiate)
     → Block A … E (A1/A2 pairs, rest by block tier)
     → ★ Signature Hold,
   plus an optional Sunday recovery. Each day's Block A1 is the lift that
   runs Hepburn double progression by default. On top of that base sit
   optional switches from named methods: PHUL / PHAT splits, a set scheme
   (StrongLifts, Bill Starr or Reg Park 5×5, Gironda 8×8, German Volume 10×10, Hepburn A or B), 1% Fitness pairing and the
   progression rule. Rule-based, no AI: the same choices
   give the same program, and "Shuffle exercises" picks other options.
   The coach previews it and loads it for the client chosen on Coach >
   Programs, the same way as a preset (window.bnbLoadProgramForClient in
   training-core), then lands in Program Builder to fine-tune it.
   Loaded on demand when Coach > Programs opens (bnbLoadModule).
   ========================================================================= */
(function(){

  const EQUIPMENT = [
    ['db', 'Dumbbells'], ['bench', 'Bench'], ['bb', 'Barbell & plates'],
    ['cable', 'Cables & machines'], ['bar', 'Pull-up / dip bar']
  ];
  const EQ_NAME = { db:'Dumbbell', bb:'Barbell', bench:'Bench', cable:'Cable/Machine', bar:'Bar' };

  /* Exercise library: movement pattern → options, best first when the
     equipment is there. [name, needs, dose] — needs is the equipment it
     can't do without (bodyweight needs nothing); dose overrides the goal's
     sets/reps: { reps, sets, per } where per is '/leg' or '/side'. */
  const L = {
    squat: [['Back Squat', ['bb']], ['Heel-Elevated Goblet Squat', ['db']], ['Zercher Squat', ['bb']], ['Goblet Squat', ['db']], ['Tempo Bodyweight Squat (3 sec down)', []]],
    hinge: [['Romanian Deadlift', ['bb']], ['Dumbbell Romanian Deadlift', ['db']], ['Trap Bar / Conventional Deadlift', ['bb']], ['Single-Leg Dumbbell RDL', ['db'], { per:'/leg' }], ['Single-Leg RDL (bodyweight)', [], { per:'/leg' }]],
    lunge: [['Bulgarian Split Squat', ['db', 'bench'], { per:'/leg' }], ['Dumbbell Reverse Lunge', ['db'], { per:'/leg' }], ['Walking Lunges', ['db'], { per:'/leg' }], ['Bulgarian Split Squat (bodyweight)', ['bench'], { per:'/leg' }], ['Reverse Lunge', [], { per:'/leg' }]],
    stepup: [['Dumbbell Step-Up', ['db', 'bench'], { per:'/leg' }], ['Barbell Step-Up', ['bb', 'bench'], { per:'/leg' }], ['Step-Up (stairs or a box)', [], { per:'/leg' }]],
    lateral_leg: [['Goblet Cossack Squat', ['db'], { per:'/leg' }], ['Cossack Squats', [], { per:'/leg' }]],
    // NROL Supercharged's categories (any exercise in the category fits; these alternate).
    push: [['Dumbbell Bench Press', ['db', 'bench']], ['Dumbbell Shoulder Press', ['db']], ['Barbell Bench Press', ['bb', 'bench']], ['Military Press', ['bb']], ['Push-ups', []], ['Pike Push-ups', []]],
    pull: [['Dumbbell Three-Point Row', ['db', 'bench'], { per:'/side' }], ['Chin-ups', ['bar']], ['Standing Cable Row', ['cable']], ['Lat Pulldown', ['cable']], ['Bent-Over Dumbbell Row', ['db']], ['Inverted Row (under a sturdy table)', []]],
    sls: [['Single-Leg Romanian Deadlift', ['db'], { per:'/side' }], ['Dumbbell Step-Up', ['db', 'bench'], { per:'/side' }], ['Step-Up (stairs or a box)', [], { per:'/side' }], ['Single-Leg RDL (bodyweight)', [], { per:'/side' }]],
    combo: [['Dumbbell Squat and Press', ['db']], ['Dumbbell Romanian Deadlift and Row', ['db']], ['Push-up and One-Arm Dumbbell Row', ['db']], ['Reverse Lunge and Shoulder Press', ['db']], ['Squat Thrust', []], ['Lunge with Rotation', []]],
    quad_iso: [['Leg Extensions', ['cable']], ['Dumbbell Spanish Squat (feet hooked)', ['db']], ['Reverse Nordic Curl', []]],
    adductor: [['Copenhagen Plank', ['bench'], { reps:'20–30 sec', per:'/side' }], ['Short-Lever Copenhagen Plank (knee on a chair)', [], { reps:'20–30 sec', per:'/side' }]],
    hipflexor: [['Standing Cable Hip Flexion', ['cable'], { per:'/side' }], ['Hanging Knee Raise', ['bar']], ['Seated Knee Raise (dumbbell on thigh)', ['db'], { per:'/side' }], ['Standing Knee Drive', [], { per:'/side' }]],
    hamcurl: [['Lying Leg Curls', ['cable']], ['Nordic Curls', [], { sets:'4', reps:'3–5' }], ['Slider Leg Curl', []]],
    glute: [['Barbell Hip Thrust', ['bb', 'bench']], ['Dumbbell Hip Thrust', ['db', 'bench']], ['Dumbbell Glute Bridge', ['db']], ['Single-Leg Glute Bridge', [], { per:'/leg' }]],
    calf: [['Standing Calf Raises', ['cable'], { reps:'15–20' }], ['Standing Dumbbell Calf Raise', ['db'], { reps:'15–20' }], ['Single-Leg Calf Raise', [], { reps:'15–20', per:'/leg' }]],
    lowback: [['Back Extensions', ['cable'], { reps:'12–15' }], ['Dumbbell Good Morning', ['db'], { reps:'12–15' }], ['Prone Superman', [], { reps:'12–15' }]],
    hpush: [['Barbell Bench Press', ['bb', 'bench']], ['Flat Dumbbell Bench Press', ['db', 'bench']], ['Dumbbell Floor Press', ['db']], ['Push-ups', []]],
    hpush_incline: [['Incline Barbell Bench Press', ['bb', 'bench']], ['Incline Dumbbell Press', ['db', 'bench']], ['Dumbbell Floor Press (feet up)', ['db']], ['Feet-Elevated Push-ups', []]],
    pushup: [['Deficit Push-ups (hands on dumbbells)', ['db'], { reps:'15–20' }], ['Push-ups', [], { reps:'15–20' }]],
    dips: [['Dips', ['bar']], ['Bench Dips', ['bench']], ['Diamond Push-ups', []]],
    chest_iso: [['Cable Flyes', ['cable']], ['Dumbbell Flyes', ['db', 'bench']], ['Wide Push-ups', []]],
    hpull: [['Chest-Supported Dumbbell Row', ['db', 'bench']], ['Barbell Row', ['bb']], ['Seated Cable Row', ['cable']], ['Bent-Over Dumbbell Row', ['db']], ['Inverted Row (under a sturdy table)', []]],
    hpull_uni: [['Single-Arm Dumbbell Row', ['db'], { per:'/side' }], ['Single-Arm Cable Row', ['cable'], { per:'/side' }], ['T-Bar Row', ['bb']], ['Inverted Row (under a sturdy table)', []]],
    vpush: [['Military Press', ['bb']], ['Half-Kneeling Single-Arm Dumbbell Press', ['db'], { per:'/side' }], ['Seated Arnold Press', ['db', 'bench']], ['Pike Push-ups', []]],
    vpull: [['Weighted Pull-ups', ['bar']], ['Wide Cable Lat Pulldowns', ['cable']], ['Dumbbell Pullover', ['db', 'bench']], ['Floor Pullover', ['db']], ['Inverted Row (under a sturdy table)', []]],
    pullover: [['Pullovers', ['db', 'bench']], ['Straight-Arm Pulldowns', ['cable']], ['Floor Pullover', ['db']], ['Prone Y-Raise', []]],
    lateral: [['Dumbbell Lateral Raise', ['db']], ['Cable Lateral Raise', ['cable']], ['Prone Y-Raise', []]],
    reardelt: [['Face Pulls', ['cable']], ['Bent-Over Rear Delt Fly', ['db']], ['Prone Reverse Fly', []]],
    trap: [['Dumbbell Shrug', ['db']], ['Barbell Shrug', ['bb']], ['Scapular Pull-ups', ['bar']], ['Prone Y-T-W Raises', []]],
    triceps: [['Overhead Dumbbell Triceps Extension', ['db']], ['Cable Pushdowns', ['cable']], ['Close-Grip Bench Press', ['bb', 'bench']], ['Bench Dips', ['bench']], ['Diamond Push-ups', []]],
    biceps: [['Incline Dumbbell Curl', ['db', 'bench']], ['E-Z Bar Curl', ['bb']], ['Hammer Curl', ['db']], ['Cable Curl', ['cable']], ['Chin-ups', ['bar']], ['Towel Isometric Curl', [], { reps:'30 sec' }]],
    carry: [["Farmer's Carry", ['db'], { reps:'40 m' }], ['Suitcase Carry', ['db'], { reps:'20 m', per:'/side' }], ['Bear Crawl', [], { reps:'20 m' }]]
  };

  /* Day templates: a focus (warm-up, potentiation and hold follow it) and
     its blocks as pairs of patterns, A first. */
  const DAYS = {
    fbA: { title:'Full Body A — Squat, Horizontal Push & Pull', focus:'squat', core:true,
      blocks:[['squat', 'hpull'], ['hpush', 'hpull_uni'], ['lateral_leg', 'lateral'], ['adductor', 'calf'], ['triceps', 'biceps']] },
    fbB: { title:'Full Body B — Hinge, Single Leg & Overhead', focus:'hinge', core:true,
      blocks:[['hinge', 'vpush'], ['lunge', 'vpull'], ['glute', 'reardelt'], ['hamcurl', 'trap'], ['hipflexor', 'lowback']] },
    fbC: { title:'Full Body C — Chest, Shoulders & Arms + Carry', focus:'push', core:true,
      blocks:[['hpush_incline', 'hpull'], ['stepup', 'lateral'], ['triceps', 'biceps'], ['pushup', 'biceps'], ['carry']] },
    fb2A: { title:'Full Body A — Squat, Push & Pull', focus:'squat', core:true,
      blocks:[['squat', 'hpull'], ['hpush', 'vpull'], ['lunge', 'lateral'], ['adductor', 'calf'], ['triceps', 'biceps']] },
    fb2B: { title:'Full Body B — Hinge, Press & Row', focus:'hinge', core:true,
      blocks:[['hinge', 'vpush'], ['hpush_incline', 'hpull_uni'], ['glute', 'reardelt'], ['hamcurl', 'hipflexor'], ['carry']] },
    upH: { title:'Upper — Rows & Bench Presses', focus:'push', core:true,
      blocks:[['hpush_incline', 'hpull'], ['hpush', 'hpull_uni'], ['chest_iso', 'reardelt'], ['triceps', 'biceps'], ['lateral']] },
    loQ: { title:'Lower — Quads, Adductors & Hip Flexors', focus:'squat', core:false,
      blocks:[['squat', 'hamcurl'], ['lunge', 'lateral_leg'], ['adductor', 'hipflexor'], ['calf'], ['carry']] },
    upV: { title:'Upper — Vertical Push & Pull', focus:'pull', core:true,
      blocks:[['vpush', 'vpull'], ['lateral', 'pullover'], ['trap', 'reardelt'], ['triceps', 'biceps'], ['carry']] },
    loG: { title:'Lower — Glutes, Hamstrings & Low Back', focus:'hinge', core:false,
      blocks:[['hinge', 'lunge'], ['glute', 'hamcurl'], ['stepup', 'adductor'], ['calf'], ['lowback']] },
    arms: { title:'Chest & Arms', focus:'push', core:true,
      blocks:[['pushup', 'dips'], ['triceps', 'biceps'], ['chest_iso', 'biceps'], ['lateral', 'reardelt']] },
    // PHUL (Brandon Campbell): heavy days at 3–5 reps, size days at 8–12.
    phulUP: { title:'Upper Power', focus:'push', core:true, style:'power',
      blocks:[['hpush', 'hpull'], ['hpush_incline', 'vpull'], ['vpush', 'biceps'], ['triceps']] },
    phulLP: { title:'Lower Power', focus:'squat', core:false, style:'power',
      blocks:[['squat', 'hamcurl'], ['hinge', 'calf'], ['lunge', 'quad_iso']] },
    phulUH: { title:'Upper Hypertrophy', focus:'push', core:true, style:'hyper',
      blocks:[['hpush_incline', 'hpull'], ['chest_iso', 'hpull_uni'], ['lateral', 'biceps'], ['triceps']] },
    phulLH: { title:'Lower Hypertrophy', focus:'squat', core:false, style:'hyper',
      blocks:[['squat', 'lunge'], ['quad_iso', 'hamcurl'], ['calf']] },
    // PHAT (Layne Norton): two power days, three size days opening with speed work.
    phatUP: { title:'Upper Body Power', focus:'pull', core:true, style:'power',
      blocks:[['hpull', 'vpull'], ['hpush', 'dips'], ['vpush', 'biceps'], ['triceps']] },
    phatLP: { title:'Lower Body Power', focus:'squat', core:false, style:'power',
      blocks:[['squat', 'quad_iso'], ['hinge', 'hamcurl'], ['calf']] },
    phatBS: { title:'Back & Shoulders Hypertrophy', focus:'pull', core:true, style:'hyper', speed:true,
      blocks:[['hpull', 'vpull'], ['hpull_uni', 'trap'], ['vpush', 'lateral'], ['reardelt']] },
    phatLH: { title:'Lower Body Hypertrophy', focus:'squat', core:false, style:'hyper', speed:true,
      blocks:[['squat', 'lunge'], ['quad_iso', 'hinge'], ['hamcurl', 'calf']] },
    phatCA: { title:'Chest & Arms Hypertrophy', focus:'push', core:true, style:'hyper', speed:true,
      blocks:[['hpush', 'hpush_incline'], ['chest_iso', 'biceps'], ['triceps', 'biceps'], ['triceps']] }
  };
  /* NROL Supercharged (Schuler & Cosgrove, 2012): each program's A/B (or
     A–D) workout templates — core, a power or combination move, strength
     exercises by movement category with the book's sets × reps, and the
     finisher (intervals, metabolic circuit, complex or Free Zone). Our
     warm-up, block style and Signature Hold wrap around them. */
  const ROT = (a, b, c) => ({ sets: [a[0], b[0], c[0]].join(' / '), reps: `${a[1]} / ${b[1]} / ${c[1]} — 1st & 4th time ${a.join('×')}, 2nd & 5th ${b.join('×')}, 3rd & 6th ${c.join('×')}` });
  const S = (p, sets, reps) => ({ p, sets, reps });
  const NROL_TPL = {
    BT1: { A: { core:[['stab', '1–2', '30 sec'], ['dyn', '1–2', '10']], pot:['power', '2', '5'], focus:'squat',
                blocks:[[S('squat', '1–2', '15'), S('pull', '1–2', '15')], [S('sls', '1–2', '15'), S('push', '1–2', '15')]], fin:['intervals', '2–4', '1 min hard / 2 min easy'] },
           B: { core:[['stab', '1–2', '30 sec'], ['dyn', '2', '10']], pot:['combo', '2', '5–8'], focus:'hinge',
                blocks:[[S('hinge', '1–2', '15'), S('push', '1–2', '15')], [S('lunge', '1–2', '15'), S('pull', '1–2', '15')]], fin:['intervals', '2–4', '1 min hard / 2 min easy'] } },
    BT2: { A: { core:[['stab', '2', '30 sec']], pot:['combo', '2', '10'], focus:'hinge',
                blocks:[[S('lunge', '2–4', '10'), S('pull', '2–4', '10')], [S('hinge', '2–4', '10'), S('push', '2–4', '10')]], fin:['intervals', '3–6', '30 sec hard / 60 sec easy'] },
           B: { core:[['dyn', '2', '10']], pot:['power', '2', '5–8'], focus:'squat',
                blocks:[[S('sls', '2–4', '10'), S('push', '2–4', '10')], [S('squat', '2–4', '10'), S('pull', '2–4', '10')]], fin:['intervals', '3–6', '30 sec hard / 60 sec easy'] } },
    BT3: { A: { core:[['dyn', '2–3', '10']], pot:['power', '2', '5–8'], focus:'hinge',
                blocks:[[S('hinge', '2–3', '12'), S('push', '2–3', '12'), S('lunge', '2–3', '12')], [S('pull', '2–3', '12'), S('combo', '2–3', '12')]], fin:['intervals', '4–6', '30 sec hard / 30 sec easy'] },
           B: { core:[['dyn', '2–3', '10']], pot:['power', '2', '5–8'], focus:'squat',
                blocks:[[S('squat', '2–3', '12'), S('pull', '2–3', '12'), S('sls', '2–3', '12')], [S('push', '2–3', '12'), S('combo', '2–3', '12')]], fin:['intervals', '4–6', '30 sec hard / 30 sec easy'] } },
    BT4: { A: { core:[['dyn', '2', '10']], pot:['combo', '2', '8–10'], focus:'hinge',
                blocks:[[S('hinge', '3–4', '10'), S('push', '3–4', '10')], [S('sls', '3–4', '10'), S('pull', '3–4', '10')]], fin:['metabolic', '1–2', '15–20 sec', ['hinge', 'push', 'carry', 'pull']] },
           B: { core:[['stab', '2', '30 sec']], pot:['combo', '2', '8–10'], focus:'squat',
                blocks:[[S('squat', '3–4', '10'), S('pull', '3–4', '10')], [S('lunge', '3–4', '10'), S('push', '3–4', '10')]], fin:['metabolic', '1–2', '15–20 sec', ['squat', 'pull', 'carry', 'push']] } },
    H1: { A: { core:[['stab', '1–2', '30 sec'], ['dyn', '1–2', '10']], focus:'hinge', rot:ROT(['4', '6'], ['2', '20'], ['3', '12']),
               blocks:[['sls', 'push'], ['hinge', 'pull']], fin:['complex', '3–4', '8'] },
          B: { core:[['stab', '1–2', '30 sec'], ['dyn', '1–2', '10']], focus:'squat', rot:ROT(['3', '12'], ['4', '6'], ['2', '20']),
               blocks:[['lunge', 'push'], ['squat', 'pull']], fin:['complex', '3–4', '8'] } },
    H2: { A: { core:[['stab', '1–2', '30 sec'], ['dyn', '1–2', '10']], focus:'squat', rot:ROT(['4', '4'], ['2', '12'], ['3', '8']),
               blocks:[['squat', 'pull'], ['lunge', 'push']], fin:['complex', '4–5', '5'] },
          B: { core:[['stab', '1–2', '30 sec'], ['dyn', '1–2', '10']], focus:'hinge', rot:ROT(['3', '8'], ['4', '4'], ['2', '12']),
               blocks:[['hinge', 'pull'], ['sls', 'push']], fin:['complex', '4–5', '5'] } },
    H3: { A: { core:[['dyn', '2', '10']], focus:'hinge', rot:ROT(['4', '5'], ['2', '15'], ['3', '10']),
               blocks:[['lunge', 'push'], ['hinge', 'pull']], fin:['complex', '4–5', '6'] },
          B: { core:[['dyn', '2', '10']], focus:'squat', rot:ROT(['3', '10'], ['4', '5'], ['2', '15']),
               blocks:[['sls', 'push'], ['squat', 'pull']], fin:['complex', '4–5', '6'] } },
    SP1: { A: { core:[['stab', '2', '30 sec'], ['dyn', '2', '10']], focus:'hinge', max:[S('hinge', '2–3', '6'), S('push', '2–3', '6')],
                blocks:[[S('lunge', '2', '15'), S('pull', '2', '15'), S('sls', '2', '15'), S('push', '2', '15')]], fin:['freezone'] },
           B: { core:[['stab', '2', '30 sec'], ['dyn', '2', '10']], focus:'squat', max:[S('squat', '2–3', '6'), S('pull', '2–3', '6')],
                blocks:[[S('sls', '2', '15'), S('push', '2', '15'), S('lunge', '2', '15'), S('pull', '2', '15')]], fin:['freezone'] } }
  };
  (function(){
    const ac = [[S('push', '2–3', '8'), S('sls', '2–3', '8')], [S('pull', '3', '8'), S('carry', '2', '20–30 sec')]];
    const bd = [[S('lunge', '3', '8'), S('push', '3', '8')], [S('pull', '2–3', '12'), S('hinge', '2–3', '8')]];
    const heavy = '5, 5, 5, 5, then 8 at ~90% of the 5-rep weight';
    const d = (focus, p, sets, reps, blocks) => ({ core:[['dyn', '2', '10']], focus, max:[S(p, sets, reps)], blocks, fin:['freezone'] });
    NROL_TPL.SP2 = { A: d('squat', 'squat', '5', heavy, ac), B: d('pull', 'pull', '3', '3–6 (your best three sets)', bd),
                     C: d('hinge', 'hinge', '5', heavy, ac), D: d('push', 'push', '5', heavy, bd) };
    const wave = 'wave 7-5-3 ×2, then 6-4-2 ×2, then 5-3-1 ×2 (heavier each wave)';
    const ac3 = [[S('pull', '2–3', '10'), S('lunge', '2–3', '10')], [S('push', '2–3', '12'), S('mobility', '2', '10–12')]];
    const bd3 = [[S('sls', '3', '10'), S('pull', '3', '10')], [S('hinge', '3', '10'), S('push', '3', '10')]];
    NROL_TPL.SP3 = { A: d('hinge', 'hinge', '6', wave, ac3), B: d('push', 'push', '6', wave, bd3),
                     C: d('squat', 'squat', '6', wave, ac3), D: d('pull', 'pull', '3', '5–10 (more reps at last program\u2019s load)', bd3) };
  })();
  // Strength & Power's maximum-strength lifts: the heaviest version the kit allows.
  L.squat_max = [['Back Squat', ['bb']], ['Front Squat', ['bb']], ['Goblet Squat', ['db']], ['Tempo Bodyweight Squat (3 sec down)', []]];
  L.hinge_max = [['Deadlift', ['bb']], ['Rack Deadlift', ['bb']], ['Dumbbell Romanian Deadlift', ['db']], ['Single-Leg RDL (bodyweight)', [], { per:'/side' }]];
  L.push_max = [['Barbell Bench Press', ['bb', 'bench']], ['Military Press', ['bb']], ['Dumbbell Bench Press', ['db', 'bench']], ['Dumbbell Floor Press', ['db']], ['Push-ups', []]];
  L.pull_max = [['Weighted Chin-ups', ['bar']], ['Barbell Row', ['bb']], ['Dumbbell Three-Point Row', ['db', 'bench'], { per:'/side' }], ['Bent-Over Dumbbell Row', ['db']], ['Inverted Row (under a sturdy table)', []]];
  L.mobility = [['90/90 Switches', [], { per:'/side' }], ['Hip CARs', [], { per:'/side' }]];
  const NROL_NAMES = { BT1:'Basic Training I', BT2:'Basic Training II', BT3:'Basic Training III', BT4:'Basic Training IV',
    H1:'Hypertrophy I', H2:'Hypertrophy II', H3:'Hypertrophy III', SP1:'Strength & Power I', SP2:'Strength & Power II', SP3:'Strength & Power III' };

  // Days a week → which template on which weekday (rest days between where possible).
  const SPLITS = {
    '2': { name:'2-day full body', days:{ mon:'fb2A', thu:'fb2B' } },
    '3': { name:'3-day full body', days:{ mon:'fbA', wed:'fbB', fri:'fbC' } },
    '4': { name:'4-day upper / lower', days:{ mon:'upH', tue:'loQ', thu:'upV', fri:'loG' } },
    '4phul': { name:'4-day PHUL (power / hypertrophy)', days:{ mon:'phulUP', tue:'phulLP', thu:'phulUH', fri:'phulLH' } },
    '5': { name:'5-day split (the Training Manual’s)', days:{ mon:'upH', tue:'loQ', thu:'upV', fri:'loG', sat:'arms' } },
    '5phat': { name:'5-day PHAT (power / hypertrophy)', days:{ mon:'phatUP', tue:'phatLP', thu:'phatBS', fri:'phatLH', sat:'phatCA' } }
  };
  Object.keys(NROL_NAMES).forEach(k => {
    const four = k === 'SP2' || k === 'SP3';
    SPLITS['nrol' + k] = { name: 'NROL Supercharged — ' + NROL_NAMES[k], nrol: k, group: 'NROL Supercharged',
      days: four ? { mon:'A', tue:'B', thu:'C', fri:'D' } : { mon:'A', wed:'B', fri:'A' } };
  });
  const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const DAY_NAME = { mon:'Monday', tue:'Tuesday', wed:'Wednesday', thu:'Thursday', fri:'Friday', sat:'Saturday', sun:'Sunday' };

  // Sets × reps and rest per block tier (A = the lift that drives the day).
  const GOALS = {
    muscle:   { name:'Build muscle', A:['4', '8–10'], B:['3', '10–12'], C:['3', '10–12'], D:['3', '12–15'], E:['3', '12–15'],
                rest:{ A:'90–120 sec', B:'60–90 sec', C:'60–90 sec', D:'45–60 sec', E:'45–60 sec' }, top:10 },
    strength: { name:'Get stronger', A:['5', '4–6'], B:['4', '6–8'], C:['3', '8–10'], D:['3', '10–12'], E:['3', '10–12'],
                rest:{ A:'2–3 min', B:'90–120 sec', C:'60–90 sec', D:'60 sec', E:'60 sec' }, top:6 },
    fitness:  { name:'Fitness & fat loss', A:['3', '10–12'], B:['3', '12–15'], C:['3', '12–15'], D:['2', '15–20'], E:['2', '15–20'],
                rest:{ A:'60–90 sec', B:'45–60 sec', C:'45–60 sec', D:'30–45 sec', E:'30–45 sec' }, top:12 }
  };
  GOALS.power = { name:'Power (BnB)', A:['3','3'], B:['3','3'], C:['2','3'], D:['2','3'], E:['2','3'], rest:{A:'2 min',B:'2 min',C:'2 min',D:'2 min',E:'2 min'},top:3 };
  GOALS.conditioning = { name:'Conditioning (BnB)', A:['8','20 sec'], B:['8','20 sec'], C:['8','20 sec'], D:['8','20 sec'], E:['8','20 sec'], rest:{A:'10 sec',B:'10 sec',C:'10 sec',D:'10 sec',E:'10 sec'},top:0 };
  GOALS.holding = { ...GOALS.power, name:'Holding / stability (BnB)' };
  const BNB_MATRIX = {
    squat: { explosive:['Squat Jump',[]], holding:['Wall Sit',[]] },
    hinge: { explosive:['Broad Jump',[]], holding:['Glute Bridge Hold',[]] },
    hpush: { explosive:['Explosive Push-up',[]], holding:['Push-up Hold',[]] },
    hpull: { explosive:['Fast Light Cable Row',['cable']], holding:['Cable Row Hold',['cable']] },
    vpush: { explosive:['Dumbbell Push Press',['db']], holding:['Dumbbell Overhead Hold',['db']] },
    vpull: { explosive:['Fast Pull-up',['bar']], holding:['Flexed-arm Hold',['bar']] }
  };
  function buildBnbObjective(opts, split, eq){
    const holding = opts.goal === 'holding', power = opts.goal === 'power', method = holding ? 'holding' : 'explosive', data = {}, days = [], coverage = {};
    DAY_ORDER.forEach(k => data[k] = []);
    Object.entries(split.days).forEach(([key,tpl],i) => {
      const day = DAYS[tpl], blocks = [];
      if(opts.warmup) blocks.push(warmup(day,eq,opts.goal,i));
      if(power || holding){
        const patterns = [...new Set(day.blocks.flat().map(p=>({hpush_incline:'hpush',hpull_uni:'hpull',lunge:'squat',stepup:'squat',glute:'hinge'}[p]||p)))];
        const available = patterns.filter(p=>BNB_MATRIX[p] && has(eq,BNB_MATRIX[p][method][1]));
        const exs = available.slice(0,3).map(p=>{const e=BNB_MATRIX[p][method]; coverage[p]=(coverage[p]||0)+1; return row(e[0],holding?'2':'3',holding?'15–30 sec':'2–5',holding?'60 sec':'2 min','',equipLabel(e[1]));});
        if(exs.length) blocks.push({name:'Block A',exercises:exs});
      } else {
        const choices = ['Bodyweight Squat','Marching High Knees','Shadow Boxing','Step Jacks'];
        const count = opts.minutes >= 60 ? 3 : 2;
        for(let j=0;j<count;j++) blocks.push({name:'Tabata '+(j+1)+' · 1 min recovery after block',exercises:[row(choices[(i+j+(opts.shuffle||0))%choices.length],'8','20 sec','10 sec','','Bodyweight')]});
      }
      if(opts.hold && !holding) blocks.push(signatureHold(day,eq));
      data[key]=blocks; days.push({key,title:day.title,blocks});
    });
    if(opts.recovery){data.sun=recoveryDay(eq);days.push({key:'sun',title:'Recovery',blocks:data.sun});}
    const missing=Object.keys(BNB_MATRIX).filter(p=>!coverage[p]);
    return {data,days,name:split.name+' · '+GOALS[opts.goal].name,summary:holding?'Controlled holds, breathe continuously, stop before failure. Weekly patterns not covered: '+(missing.join(', ')||'none')+'.':power?'Explosive work only: use light resistance, stop when speed or landing quality declines, rest fully. Equipment-limited patterns omitted. Weekly power patterns not covered: '+(missing.join(', ')||'none')+'. Session length is a ceiling, not a target.':'Eight 20-second intervals with 10 seconds rest; recover one minute between blocks. Effort 7–8/10, scale impact as needed. Session length is a ceiling, not a target.'};
  }
  // PHUL / PHAT days set their own sets × reps (the Goal applies to the other splits).
  const STYLES = {
    power: { name:'power', A:['4', '3–5'], B:['3', '6–10'], C:['3', '6–10'], D:['3', '6–10'], E:['3', '6–10'],
             rest:{ A:'3–5 min', B:'2–3 min', C:'2 min', D:'2 min', E:'2 min' }, top:5 },
    hyper: { name:'hypertrophy', A:['3', '8–12'], B:['3', '8–12'], C:['3', '8–12'], D:['2', '12–15'], E:['2', '15–20'],
             rest:{ A:'90–120 sec', B:'60–90 sec', C:'60–90 sec', D:'45–60 sec', E:'45–60 sec' }, top:12 }
  };
  // Bill Starr's week: heavy, light, medium (repeating for other day counts).
  const STARR_DAY = ['heavy day', 'light day, ~80% of heavy', 'medium day, ~90% of heavy'];
  const SPEED = { sets:'6', reps:'3 — speed work: explosive, 65–70% of your 3–5 rep max', rest:'90 sec max' };

  // Set schemes from named methods, layered on the manual's blocks.
  const METHODS = {
    manual:  { name:'The manual (sets × reps by goal)' },
    '5x5':   { name:'5×5 (StrongLifts) on the main lifts', progress:'linear' },
    starr:   { name:'Bill Starr 5×5 (ramping sets, heavy / light / medium days)', progress:'starr' },
    park:    { name:'Reg Park 5×5 (2 warm-up + 3 work sets)', progress:'park' },
    gironda: { name:'Gironda 8×8 (8 sets of 8, short rest)', progress:'gironda' },
    gvt:     { name:'German Volume Training (10×10 on Block A)', progress:'gvt', blocks:3 },
    hepA:    { name:'Hepburn Program A on each A1 (8×2→8×3, then pump)', progress:'own' },
    hepB:    { name:'Hepburn Program B on each A1 (singles, then fives)', progress:'own' }
  };
  const PROGRESS = {
    auto:    'The method’s own',
    hepburn: 'Hepburn double progression (A1)',
    linear:  'Linear — more weight every session',
    double:  'Double progression (golden-era style)'
  };
  const PROGRESS_NOTE = {
    hepburn: 'Hepburn: +1 rep a session, then add load',
    linear:  '+2.5 kg each session',
    double:  'top of the range on all sets → add weight',
    gironda: 'all 8 × 8 done → add weight',
    starr:   '5 reps on the 5th set → raise every set',
    park:    'all 3 work sets of 5 → add 5–10 lb',
    gvt:     'all 10 × 10 done → add 4–5%'
  };
  const LENGTHS = { 45:3, 60:4, 75:5 };   // minutes → how many blocks after the warm-up
  // The big lifts. Anything else paired into Block A (a lunge, a leg curl…)
  // is dosed like Block B, so a strength day doesn't ask for 5 × 4–6 Cossacks.
  const MAIN = ['squat', 'hinge', 'hpush', 'hpush_incline', 'hpull', 'vpush', 'vpull'];

  /* ---------------- Choosing exercises ---------------- */
  const has = (eq, needs) => needs.every(n => eq.has(n));
  // The options this equipment allows, best first.
  const options = (pattern, eq) => (L[pattern] || []).filter(o => has(eq, o[1]));
  // Pick one: among the two best options, rotated by `turn` so the same
  // pattern twice in a week (or after a shuffle) gets the other one. Only
  // options that use the kit take turns; bodyweight is the fallback when
  // nothing else fits, never a swap for a loaded move.
  function pick(pattern, eq, turn, heavy){
    let ok = options(pattern, eq);
    if (!ok.length) return null;
    // Power days want the barbell version when there is one.
    if (heavy) ok = ok.filter(o => o[1].includes('bb')).concat(ok.filter(o => !o[1].includes('bb')));
    const loaded = ok.filter(o => o[1].length);
    const pool = loaded.length ? loaded : ok;
    const best = pool.slice(0, Math.min(2, pool.length));
    const choice = best[turn % best.length];
    const alt = ok.find(o => o !== choice);
    return { name: choice[0], needs: choice[1], dose: choice[2] || {}, alt: alt ? alt[0] : '' };
  }
  const equipLabel = needs => needs.length ? needs.map(n => EQ_NAME[n]).join('/') : 'Bodyweight';

  function row(name, sets, reps, rest, alternates, equipment){
    return { name, rest: rest || '', tempo: '', equipment: equipment || '', alternates: alternates || '', sets: sets || '', reps: reps || '' };
  }

  // Warm-up in the manual's order, fitted to the day's focus and equipment.
  function warmup(day, eq, goal, dayIdx = 0){
    const lower = day.focus === 'squat' || day.focus === 'hinge';
    const rows = [];
    rows.push(eq.has('cable') ? row('Rower', '', '3–5 min easy', '', 'Bike, Jump Rope', 'Machine')
                              : row('Jump Rope', '', '5 min', '', 'Jumping Jacks, High Knees', 'Bodyweight'));
    rows.push(lower ? row("World's Greatest Stretch", '1', '5 /side', '', 'Hip CARs, 90/90 Switches, Knee & Ankle CARs', 'Bodyweight')
                    : row('Thoracic Rotations', '1', '8 /side', '', 'Neck CARs, Shoulder CARs, Wall Slides, Wrist CARs', 'Bodyweight'));
    rows.push(lower ? row('Glute Bridge Hold', '1', '20 sec', '', '', 'Bodyweight')
                    : row('Scapular Push-ups', '1', '8', '', '', 'Bodyweight'));
    const pairs = [
      [row('Reverse Crunch','1','6–10','','','Bodyweight'),row('Dead Bug','1','6–10 /side','','','Bodyweight')],
      [row('Prone Superman','1','6–10','','','Bodyweight'),row('Bodyweight Good Morning Hold','1','15–20 sec','','','Bodyweight')],
      [row('Standing Side Bend','1','6–10 /side','','','Bodyweight'),row('Side Plank','1','15–20 sec /side','','','Bodyweight')],
      [row('Torso Rotations','1','6–10 /side','','','Bodyweight'),row('Bird Dog','1','6–10 /side','','','Bodyweight')]
    ];
    rows.push(...pairs[dayIdx % pairs.length]);
    const pot = {
      squat: row('Jump Squats', '2', '3', '60 sec', 'Box Jumps', 'Bodyweight'),
      hinge: row('Broad Jumps', '2', '3', '60 sec', eq.has('db') ? 'Dumbbell Hang High Pull' : 'Kettlebell Swings', 'Bodyweight'),
      push: row('Plyometric Push-ups', '2', '3', '60 sec', eq.has('db') ? 'Dumbbell Push Press' : 'Clap Push-ups', 'Bodyweight'),
      pull: eq.has('bar') ? row('Explosive Pull-ups', '2', '3', '60 sec', 'Dumbbell Push Press', 'Bar')
                          : row('Dumbbell Push Press', '2', '3', '60 sec', 'Plyometric Push-ups', 'Dumbbell')
    }[day.focus];
    rows.push(pot && !(pot.equipment === 'Dumbbell' && !eq.has('db')) ? pot : row('Prone Y-T-W Raises','1','5 controlled reps','','','Bodyweight'));
    return { name:'Warm-up', exercises: rows };
  }

  function signatureHold(day, eq){
    const h = {
      squat: eq.has('db') ? row('Goblet Squat Bottom Hold', '', '45–60 sec', '', 'Horse Stance', 'Dumbbell') : row('Horse Stance', '', '45–60 sec', '', 'Deep Squat Hold', 'Bodyweight'),
      hinge: row('Single-Leg Glute Bridge Hold', '', '30–45 sec /side', '', 'Hip Airplane Hold', 'Bodyweight'),
      push: row('Push-up Plank Hold', '', '45–60 sec', '', '', 'Bodyweight'),
      pull: eq.has('bar') ? row('Scapular Hang', '', '30–45 sec', '', 'Flexed-Arm Hang', 'Bar')
          : eq.has('db') ? row("Farmer's Hold", '', '45–60 sec', '', '', 'Dumbbell') : row('Bear Crawl Hold', '', '30–45 sec', '', '', 'Bodyweight')
    }[day.focus];
    return { name:'★ Signature Hold', exercises:[h] };
  }

  function recoveryDay(eq){
    return [
      { name:'Movement Practice', exercises:[
        row('Deep Squat Hold', '', '90 sec', '', '', 'Bodyweight'),
        eq.has('bar') ? row('Dead Hang', '', '60–90 sec', '', '', 'Bar')
          : eq.has('db') ? row("Farmer's Hold", '', '60 sec', '', 'Dead Hang (with a bar)', 'Dumbbell')
          : row('Bear Crawl Hold', '', '30–45 sec', '', '', 'Bodyweight')
      ]},
      { name:'Core Finisher', exercises:[
        eq.has('cable') ? row('Cable Crunches', '2', '10–12', '', '', 'Cable') : eq.has('db') ? row('Dumbbell Crunch', '2', '10–12', '', '', 'Dumbbell') : row('Crunch', '2', '15', '', '', 'Bodyweight'),
        eq.has('cable') ? row('Back Extensions', '2', '10–12', '', '', 'Machine') : row('Prone Superman', '2', '10–12', '', '', 'Bodyweight'),
        eq.has('cable') ? row('Cable Side Bends', '2', '10–12 /side', '', '', 'Cable') : eq.has('db') ? row('Dumbbell Side Bend', '2', '10–12 /side', '', '', 'Dumbbell') : row('Side Plank', '2', '20–30 sec /side', '', '', 'Bodyweight')
      ]},
      { name:'Breath Work', exercises:[ row('Box Breathing', '', '3–5 min', '', '', 'None') ] }
    ];
  }

  /* The whole program: { data: { mon: [blocks] … }, days: [{ key, title, blocks }], summary } */
  function build(opts){
    const eq = new Set(opts.equipment);
    const goal = GOALS[opts.goal] || GOALS.muscle;
    const split = SPLITS[String(opts.days)] || SPLITS['3'];
    const method = METHODS[opts.method] ? opts.method : 'manual';
    const nBlocks = Math.min(LENGTHS[opts.minutes] || 4, METHODS[method].blocks || 9);
    const progress = opts.progress && opts.progress !== 'auto' ? opts.progress
      : METHODS[method].progress === 'own' ? '' : METHODS[method].progress || 'hepburn';
    // A method's sets × reps over the goal's, on one row.
    function applyMethod(r, { tier, pattern, first, timed, per, pump, dayIdx }){
      const suffix = per ? ' ' + per : '';
      if (method === '5x5' && MAIN.includes(pattern) && (tier === 'A' || tier === 'B'))
        Object.assign(r, { sets:'5', reps:'5' + suffix, rest: tier === 'A' ? '3 min' : '2–3 min' });
      else if (method === 'starr' && MAIN.includes(pattern) && (tier === 'A' || tier === 'B'))
        Object.assign(r, { sets:'5', reps:'5' + suffix + ' (each set heavier; ' + STARR_DAY[dayIdx % 3] + ')', rest:'2–3 min' });
      else if (method === 'park' && MAIN.includes(pattern) && (tier === 'A' || tier === 'B'))
        Object.assign(r, { sets:'5', reps:'5' + suffix + ' (2 warm-up sets, then 3 at one weight)', rest: tier === 'A' ? '3–5 min' : '2 min' });
      else if (method === 'gironda' && !timed)
        Object.assign(r, { sets:'8', reps:'8' + suffix, rest:'15–30 sec' });
      else if (method === 'gvt' && !timed)
        Object.assign(r, tier === 'A' ? { sets:'10', reps:'10' + suffix, rest:'90 sec' } : { sets:'3', reps:'10–12' + suffix, rest:'60 sec' });
      else if (method === 'hepA' && pump)
        Object.assign(r, { sets:'3', reps:'6 → 8 at ~65% (one more rep each workout; at 3 × 8 add weight)' });
      else if (method === 'hepA' && first)
        Object.assign(r, { sets:'8', reps:'2 → 3 (one more 3 each workout; at 8 × 3 add 5–10 lb)', rest:'3 min' });
      else if (method === 'hepB' && pump)
        Object.assign(r, { sets:'6', reps:'3 → 5 at your 8-rep weight (up to 6 × 5, then add weight)' });
      else if (method === 'hepB' && first)
        Object.assign(r, { sets:'5 → 8', reps:'1 at your 3-rep weight (one more single each workout; at 8 add 5–10 lb)', rest:'3–5 min' });
      if (first && progress && method !== 'hepA' && method !== 'hepB') r.reps += ' · ' + PROGRESS_NOTE[progress];
    }
    const data = {}, days = [], seen = {};
    DAY_ORDER.forEach(k => { data[k] = []; });
    if (split.nrol) return buildNrol(split, eq, opts);
    if (['power','conditioning','holding'].includes(opts.goal) && !Object.values(split.days).some(t=>DAYS[t].style)) return buildBnbObjective(opts,split,eq);
    Object.entries(split.days).forEach(([key, tpl], dayIdx) => {
      const day = DAYS[tpl];
      const blocks = [];
      if (opts.warmup) blocks.push(warmup(day, eq, opts.goal, dayIdx));
      const used = new Set();
      day.blocks.slice(0, nBlocks).forEach((pair, bi) => {
        const tier = 'ABCDE'[bi];
        const exs = [];
        pair.forEach(pattern => {
          // Same pattern again this week (or this day) → its other option, so days differ.
          const speedLift = day.speed && bi === 0 && !exs.length;
          // PHAT's speed work uses the power day's own lift: the best option, heavy-first.
          let turn = speedLift ? 0 : (seen[pattern] || 0) + (opts.shuffle || 0);
          const heavy = day.style === 'power' || speedLift;
          let p = pick(pattern, eq, turn, heavy);
          if (p && used.has(p.name)) p = pick(pattern, eq, turn + 1, heavy);
          if (!p || used.has(p.name)) return;
          seen[pattern] = (seen[pattern] || 0) + 1;
          used.add(p.name);
          const scheme = day.style ? STYLES[day.style] : goal;
          const doseTier = tier === 'A' && !MAIN.includes(pattern) ? 'B' : tier;
          const [sets, reps] = scheme[doseTier];
          const d = p.dose;
          const r = row(p.name, d.sets || sets, (d.reps || reps) + (d.per ? ' ' + d.per : ''), scheme.rest[doseTier], p.alt, equipLabel(p.needs));
          const first = tier === 'A' && !exs.length;
          if (first && day.speed) Object.assign(r, { name: r.name + ' — speed work', sets: SPEED.sets, reps: SPEED.reps, rest: SPEED.rest });
          else applyMethod(r, { tier, pattern, first, timed: !!d.reps, per: d.per, dayIdx });
          r._p = pattern;
          exs.push(r);
          // Hepburn A/B: the A1 lift's pump sets follow its power sets.
          if (first && !day.speed && (method === 'hepA' || method === 'hepB')){
            exs.push(row(p.name + ' (pump)', '', '', '2 min', '', r.equipment));
            applyMethod(exs[exs.length - 1], { tier, pattern, pump: true });
            exs[exs.length - 1]._p = pattern;
            exs[exs.length - 1]._pump = true;
          }
        });
        if (exs.length) blocks.push({ name: 'Block ' + tier, exercises: exs });
      });
      if (opts.pairing === 'onepct') pairOnePercent(blocks);
      // Letters stay in order even if a block came out empty.
      blocks.filter(b => /^Block /.test(b.name)).forEach((b, i) => { b.name = 'Block ' + String.fromCharCode(65 + i); });
      if (!opts._keepTags) blocks.forEach(b => b.exercises.forEach(r => { delete r._p; delete r._pump; }));   // _keepTags: tests only
      if (opts.hold) blocks.push(signatureHold(day, eq));
      data[key] = blocks;
      days.push({ key, title: day.title, blocks });
    });
    if (opts.recovery){
      data.sun = recoveryDay(eq);
      days.push({ key:'sun', title:'Recovery', blocks: data.sun });
    }
    const a1 = days.filter(d => d.key !== 'sun').map(d => (d.blocks.find(b => b.name === 'Block A') || { exercises:[{}] }).exercises[0].name).filter(n => n && !/speed work/.test(n));
    const styled = Object.values(split.days).some(t => DAYS[t].style);
    const progressText = {
      hepburn: `Block A1 lifts run Hepburn double progression (add a rep per session until every set reaches the top of the range, then add load): ${a1.join(', ')}.`,
      linear: `Linear progression: add about 2.5 kg every session the sets are all completed (5 kg on deadlifts); fail a weight three sessions running, drop 10% and build back.`,
      double: `Double progression on every lift: work up to the top of the rep range on all sets, then add weight and start again at the bottom.`,
      starr: `Bill Starr's rule: when all 5 reps come on the fifth set, raise every set next time — small jumps, as little as 2.5 lb a week.`,
      park: `Reg Park's rule: when all three work sets reach 5 reps, add 5–10 lb to every set. No training to failure.`,
      gironda: `Gironda's rule: keep one weight for all 8 sets; when all 8 × 8 are done with good form and short rest, add weight.`,
      gvt: `German Volume Training: start Block A at about 60% of your max (a weight you could lift 20 times); when all 10 × 10 are done, add 4–5%.`
    }[progress] || '';
    const methodText = {
      '5x5': 'Main lifts in Blocks A and B run 5 × 5. ',
      starr: 'Main lifts in Blocks A and B run Bill Starr\u2019s 5 × 5 — each set heavier than the last — with the training days rotating heavy, light (~80%) and medium (~90%). ',
      park: 'Main lifts in Blocks A and B run Reg Park\u2019s 5 × 5: two warm-up sets, then three work sets of 5 at one weight, 3–5 min rest on Block A. ',
      gironda: 'Every block runs Gironda\u2019s 8 × 8 with 15–30 sec rest — an advanced shock routine, not for every week. ',
      gvt: 'Block A runs 10 × 10 (90 sec rest), Blocks B–C 3 × 10–12; the session stops at three blocks. Expect real soreness. ',
      hepA: 'Each Block A1 runs Hepburn\u2019s Program A: 8 × 2 building to 8 × 3, then a pump of 3 × 6 building to 3 × 8. ',
      hepB: 'Each Block A1 runs Hepburn\u2019s Program B: singles at a 3-rep weight building from 5 to 8, then 6 × 3 building to 6 × 5. Run it for about six weeks. '
    }[method] || '';
    const kit = opts.equipment.length ? opts.equipment.map(k => EQUIPMENT.find(e => e[0] === k)[1]).join(', ') : 'bodyweight only';
    return {
      data, days,
      name: `${split.name}${method !== 'manual' ? ' · ' + METHODS[method].name.split(' (')[0] : ''}${opts.pairing === 'onepct' ? ' · 1% pairing' : ''}${styled ? '' : ' · ' + goal.name.toLowerCase()} · ${kit}`,
      summary: `${split.name}, about ${opts.minutes} min a session, with ${kit.toLowerCase()}. Each day runs the manual's way: `
        + `${opts.warmup ? 'a Warm-up block (Pulse, Mobilize, Activate, Core, Potentiate), ' : ''}`
        + `lettered A1/A2 blocks${styled ? ' (power days heavy at 3–5 reps with 3–5 min rest on Block A, hypertrophy days 8–20 reps' + (Object.values(split.days).some(t => DAYS[t].speed) ? ', each opening with speed work' : '') + ')' : ` (rest ${goal.rest.A} on A, ${goal.rest.B} on B/C, ${goal.rest.D} on D/E)`}`
        + `${opts.hold ? ' and a Signature Hold' : ''}. ` + methodText
        + (opts.pairing === 'onepct' ? '1% Fitness pairing: each superset puts a leg move with an upper-body one — pulls with squats and lunges, pushes with hinges — legs first, so grip never works twice in a row. A move with no partner the rule allows is done as straight sets. It fits full-body days best; on upper/lower days most pairs end up push with pull. ' : '')
        + progressText
    };
  }

  /* 1% Fitness pairing (Mike Sheridan, Principle #5): every superset puts
     a leg move with an upper-body move — upper pull with lower "bend"
     (squat / knee-dominant), upper push with lower "extend" (hinge /
     hip-dominant) — so the grip never works twice in a row, and the legs go
     first. Upper moves left over pair push with pull; accessories (calves,
     adductors, hip flexors, carries) keep their place at the end. Re-pairs
     a day's lettered blocks in place, keeping each lift's sets, reps and
     rest. */
  const PAIR_CLASS = {
    bend: ['squat', 'squat_max', 'lunge', 'stepup', 'lateral_leg', 'quad_iso'],
    extend: ['hinge', 'hinge_max', 'glute', 'hamcurl', 'lowback'],
    pull: ['hpull', 'hpull_uni', 'vpull', 'pullover', 'reardelt', 'biceps', 'trap', 'pull', 'pull_max'],
    push: ['hpush', 'hpush_incline', 'vpush', 'pushup', 'dips', 'chest_iso', 'triceps', 'lateral', 'push', 'push_max']
  };
  const classOf = p => Object.keys(PAIR_CLASS).find(k => PAIR_CLASS[k].includes(p)) || 'other';
  function pairOnePercent(blocks){
    const main = blocks.filter(b => /^Block /.test(b.name));
    if (!main.length) return;
    // Units: a lift and any pump sets that belong to it, in their original order.
    const units = [];
    main.forEach(b => b.exercises.forEach(r => {
      if (r._pump && units.length) units[units.length - 1].rows.push(r);
      else units.push({ cls: classOf(r._p), rows: [r] });
    }));
    const take = cls => { const i = units.findIndex(u => !u.used && u.cls === cls); if (i < 0) return null; units[i].used = true; return units[i]; };
    const pairs = [];
    // Legs first, in the order they came (so the day's main leg lift stays in Block A).
    units.forEach(u => {
      if (u.used || (u.cls !== 'bend' && u.cls !== 'extend')) return;
      u.used = true;
      const partner = take(u.cls === 'bend' ? 'pull' : 'push');
      pairs.push(partner ? [u, partner] : [u]);
    });
    // Upper moves left over: push with pull.
    units.forEach(u => {
      if (u.used || (u.cls !== 'push' && u.cls !== 'pull')) return;
      u.used = true;
      const partner = take(u.cls === 'push' ? 'pull' : 'push');
      pairs.push(partner ? [u, partner] : [u]);
    });
    // A leg or upper move still on its own takes an accessory (calves,
    // adductors, hip flexors, a carry) as its partner, which competes with neither.
    pairs.forEach(pr => {
      if (pr.length !== 1) return;
      const acc = take('other');
      if (acc) pr.push(acc);
    });
    // Accessories left over keep their place at the end, two to a block.
    const rest = units.filter(u => !u.used);
    for (let i = 0; i < rest.length; i += 2) pairs.push(rest.slice(i, i + 2));
    const rebuilt = pairs.map(pr => ({ name: 'Block ?', exercises: pr.flatMap(u => u.rows) }));   // lettered by the caller
    const at = blocks.indexOf(main[0]);
    blocks.splice(at, main.length, ...rebuilt);
  }

  /* NROL Supercharged days: the book's template, filled from the client's equipment. */
  function buildNrol(split, eq, opts){
    const data = {}, days = [], seen = {};
    DAY_ORDER.forEach(k => { data[k] = []; });
    const tpl = NROL_TPL[split.nrol];
    const fill = (pattern, used) => {
      const turn = (seen[pattern] || 0) + (opts.shuffle || 0);
      let p = pick(pattern, eq, turn);
      if (p && used.has(p.name)) p = pick(pattern, eq, turn + 1);
      if (!p || used.has(p.name)) return null;
      seen[pattern] = (seen[pattern] || 0) + 1;
      used.add(p.name);
      return p;
    };
    // The book's rest: about 30 sec after 12+ reps, 60 after 8–10, 90 after 4–6.
    const restFor = reps => /^(3|4|5|6)\b|3–6|5–10|wave|5, 5/.test(reps) ? '90 sec' : /^(8|10|8–10)\b/.test(reps) ? '60 sec' : '30 sec';
    const made = {};
    Object.entries(split.days).forEach(([key, letter]) => {
      // The book keeps the same exercises every time a workout comes round.
      if (made[letter]){ data[key] = JSON.parse(JSON.stringify(made[letter])); days.push({ key, title: 'Workout ' + letter, blocks: data[key] }); return; }
      const w = tpl[letter], blocks = [], used = new Set();
      const day = { focus: w.focus, core: true };
      if (opts.warmup){
        const wu = warmup(day, eq, opts.goal);
        // The book's core work in the Core slot, and its power or combination move as the Potentiate.
        const coreRows = w.core.map(([kind, sets, reps]) => kind === 'stab'
          ? row('Plank (any variation)', sets, reps, '45 sec', 'Side Plank', 'Bodyweight')
          : (eq.has('cable') ? row('Cable Half-Kneeling Chop', sets, reps + ' /side', '45 sec', 'Mountain Climber', 'Cable') : row('Mountain Climber', sets, reps + ' /side', '45 sec', 'Dead Bug', 'Bodyweight')));
        const rows = wu.exercises.slice(0, 3).concat(coreRows, wu.exercises.slice(-1));
        if (w.pot){
          const last = rows.length - 1;
          const [kind, sets, reps] = w.pot;
          const p = kind === 'combo' ? fill('combo', used) : null;
          rows[last] = p ? row(p.name, sets, reps + (p.dose.per ? ' ' + p.dose.per : ''), '60 sec', p.alt, equipLabel(p.needs))
                         : Object.assign(rows[last], { sets, reps, rest:'60 sec' });
        } else rows.pop();
        blocks.push({ name:'Warm-up', exercises: rows });
      }
      const strength = [];
      if (w.max) strength.push(w.max);
      w.blocks.forEach(b => strength.push(b));
      strength.forEach((items, bi) => {
        const exs = [];
        const isMax = w.max && bi === 0;
        items.forEach(it => {
          const slot = typeof it === 'string' ? { p: it } : it;
          const p = fill(isMax && L[slot.p + '_max'] ? slot.p + '_max' : slot.p, used);
          if (!p) return;
          const sets = slot.sets || (w.rot && w.rot.sets) || '3';
          const reps = slot.reps || (w.rot && w.rot.reps) || '10';
          const timed = /sec/.test(reps);
          exs.push(row(p.name, sets, reps + (!timed && p.dose.per ? ' ' + p.dose.per : ''), isMax ? '2 min (full recovery)' : w.rot ? '30–90 sec (longer for the heavy sets)' : restFor(reps), p.alt, equipLabel(p.needs)));
        });
        if (exs.length) blocks.push({ name: 'Block ' + 'ABCDE'[blocks.filter(b => /^Block /.test(b.name)).length], exercises: exs });
      });
      const [type, fsets, freps, cats] = w.fin;
      if (type === 'intervals')
        blocks.push({ name:'Intervals', exercises:[ row(eq.has('cable') ? 'Intervals — rower, bike or sprints' : 'Intervals — sprints, jump rope or burpees', fsets, freps, '', '', eq.has('cable') ? 'Machine' : 'Bodyweight') ] });
      else if (type === 'metabolic')
        blocks.push({ name:'Metabolic circuit — 15–20 sec each, 90 sec after the round', exercises: cats.map(c => { const p = fill(c, used) || fill(c, new Set()); return row(p.name, fsets, freps, '—', p.alt, equipLabel(p.needs)); }) });
      else if (type === 'complex')
        blocks.push({ name:'Complex', exercises:[ row(eq.has('db') || eq.has('bb') ? 'Complex — Romanian Deadlift → Bent-Over Row → Squat and Press, one weight' : 'Complex — Squat → Push-up → Reverse Lunge',
          fsets, freps + ' each, no rest between', '90 sec after the round', '', eq.has('bb') ? 'Barbell' : eq.has('db') ? 'Dumbbell' : 'Bodyweight') ] });
      else if (type === 'freezone')
        blocks.push({ name:'Free Zone', exercises:[ row('Free Zone — any two exercises you like', '', '8–10 reps each, as many sets as you can in 5 min', 'as needed', '', '') ] });
      if (opts.hold) blocks.push(signatureHold(day, eq));
      data[key] = blocks;
      made[letter] = blocks;
      days.push({ key, title: 'Workout ' + letter, blocks });
    });
    if (opts.recovery){ data.sun = recoveryDay(eq); days.push({ key:'sun', title:'Recovery', blocks: data.sun }); }
    const kit = opts.equipment.length ? opts.equipment.map(k => EQUIPMENT.find(e => e[0] === k)[1]).join(', ') : 'bodyweight only';
    const fam = split.nrol.replace(/\d/, '');
    const how = { BT:'Aim for the top of each rep range; when every set gets there, go heavier next time. Do each workout about six times (four if you\u2019ve trained this way before), then move to the next program.',
      H:'Each exercise rotates through three set/rep schemes — note your weight for each scheme and beat it the next time it comes round. Do each workout six times.',
      SP:'The first block is maximum strength: thorough warm-up sets, full rest, the heaviest weight you can handle with good form. The rest builds muscle — keep the rest short. ' + (split.nrol === 'SP1' ? 'Each workout six times.' : 'Each workout three times.') }[fam];
    return {
      data, days,
      name: `${split.name} · ${kit}`,
      summary: `${split.name}, adapted from Lou Schuler & Alwyn Cosgrove\u2019s The New Rules of Lifting Supercharged, with ${kit.toLowerCase()}. `
        + `${opts.warmup ? 'Our Warm-up block carries the book\u2019s core work and its power or combination move; then come ' : 'Each workout runs '}the book\u2019s strength exercises by movement category, `
        + `${{ intervals:'and intervals', metabolic:'and a metabolic circuit', complex:'and a complex', freezone:'and the Free Zone' }[tpl.A.fin[0]]}${opts.hold ? ', with a Signature Hold to finish' : ''}. ${how} `
        + `NROL programs set their own sets, reps and pairs, so Goal, Method and Pairing don\u2019t apply.`
    };
  }

  /* ---------------- Program Builder panel ---------------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const STORE = 'bnb-program-generator-v1';
  let state = (function(){
    try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(STORE)) || {}); } catch (e){ return defaults(); }
  })();
  function defaults(){ return { equipment:['db', 'bench'], days:'3', goal:'muscle', minutes:60, method:'manual', progress:'auto', pairing:'template', warmup:true, hold:true, recovery:true, shuffle:0 }; }
  function remember(){ try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e){} }
  let built = null;

  function draw(){
    const box = document.getElementById('program-generator');
    if (!box) return;
    box.innerHTML = `
      <div class="pg-form">
        <div class="field"><label>Equipment</label>
          <div class="pg-checks">${EQUIPMENT.map(([k, n]) => `<label class="pg-check"><input type="checkbox" data-eq="${k}"${state.equipment.includes(k) ? ' checked' : ''}> ${esc(n)}</label>`).join('')}
            <span class="field-hint">Bodyweight moves are always allowed.</span></div></div>
        <div class="pg-row">
          <div class="field"><label>Days a week / program</label><select id="pg-days">${daysOptions()}</select></div>
          <div class="field"><label>Goal (named splits retain their own prescriptions)</label><select id="pg-goal">${Object.entries(GOALS).map(([k, g]) => `<option value="${k}"${k === state.goal ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Session length</label><select id="pg-minutes">${Object.keys(LENGTHS).map(m => `<option value="${m}"${+m === +state.minutes ? ' selected' : ''}>about ${m} min</option>`).join('')}</select></div>
        </div>
        <div class="pg-row pg-row-2">
          <div class="field"><label>Method (Power / Conditioning use BnB prescriptions)</label><select id="pg-method">${Object.entries(METHODS).map(([k, m]) => `<option value="${k}"${k === state.method ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Progression</label><select id="pg-progress">${Object.entries(PROGRESS).map(([k, n]) => `<option value="${k}"${k === state.progress ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
          <div class="field"><label>Pairing</label><select id="pg-pairing">${[['template', 'The day\u2019s own pairs'], ['onepct', '1% Fitness: pull + bend, push + extend, legs first']].map(([k, n]) => `<option value="${k}"${k === state.pairing ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
        </div>
        <div class="pg-checks">
          <label class="pg-check"><input type="checkbox" id="pg-warmup"${state.warmup ? ' checked' : ''}> Warm-up block</label>
          <label class="pg-check"><input type="checkbox" id="pg-hold"${state.hold ? ' checked' : ''}> Signature Hold</label>
          <label class="pg-check"><input type="checkbox" id="pg-recovery"${state.recovery ? ' checked' : ''}> Sunday recovery</label>
        </div>
        <div class="crud-actions" style="padding-left:0;">
          <button class="btn2 primary" type="button" id="pg-build">Build Program</button>
          <button class="btn2" type="button" id="pg-shuffle"${built ? '' : ' disabled'}>Shuffle Exercises</button>
          <button class="btn2" type="button" id="pg-load"${built ? '' : ' disabled'}>Load for Client</button>
        </div>
      </div>
      <div id="pg-preview">${built ? preview(built) : ''}</div>`;

    const read = () => {
      state.equipment = [...box.querySelectorAll('[data-eq]')].filter(c => c.checked).map(c => c.dataset.eq);
      state.days = box.querySelector('#pg-days').value;
      state.method = box.querySelector('#pg-method').value;
      state.progress = box.querySelector('#pg-progress').value;
      state.pairing = box.querySelector('#pg-pairing').value;
      state.goal = box.querySelector('#pg-goal').value;
      state.minutes = +box.querySelector('#pg-minutes').value;
      state.warmup = box.querySelector('#pg-warmup').checked;
      state.hold = box.querySelector('#pg-hold').checked;
      state.recovery = box.querySelector('#pg-recovery').checked;
      remember();
    };
    // Changing a choice after building rebuilds straight away.
    box.querySelectorAll('.pg-form input, .pg-form select').forEach(el => el.onchange = () => { read(); if (built){ built = build(state); draw(); } });
    box.querySelector('#pg-build').onclick = () => { read(); state.shuffle = 0; remember(); built = build(state); draw(); };
    box.querySelector('#pg-shuffle').onclick = () => { read(); state.shuffle++; remember(); built = build(state); draw(); };
    box.querySelector('#pg-load').onclick = () => {
      if (!built || typeof window.bnbLoadProgramForClient !== 'function') return;
      const picker = document.getElementById('programs-client-picker') || document.getElementById('admin-client-picker');
      const who = picker && picker.selectedOptions[0] ? picker.selectedOptions[0].textContent.trim() : 'the client chosen above';
      if (!confirm(`Load this program (${built.name}) for ${who}? This replaces the week in the editor. Client changes require approval.`)) return;
      Promise.resolve(window.bnbLoadProgramForClient(built.data)).then(ok => { if(ok===false)return;
        alert('Program loaded — opening it in Program Builder.');
        if (typeof window.bnbOpenProgramBuilder === 'function') window.bnbOpenProgramBuilder();
      });
    };
  }

  // Our splits first, then each named family in its own group.
  function daysOptions(){
    const opt = ([n, s]) => `<option value="${n}"${n === String(state.days) ? ' selected' : ''}>${esc(s.nrol ? (s.nrol.startsWith('SP') && s.nrol !== 'SP1' ? '4' : '3') + ' — ' + NROL_NAMES[s.nrol] : n.charAt(0) + ' — ' + s.name)}</option>`;
    const all = Object.entries(SPLITS);
    return all.filter(([, s]) => !s.group).map(opt).join('')
      + `<optgroup label="NROL Supercharged (Schuler & Cosgrove)">${all.filter(([, s]) => s.group).map(opt).join('')}</optgroup>`;
  }

  function preview(p){
    const presc = ex => [ex.sets ? ex.sets + ' × ' : '', ex.reps].join('');
    return `
      <p class="field-hint pg-summary">${esc(p.summary)}</p>
      <div class="pg-days">${p.days.map(d => `
        <div class="pg-day">
          <h4>${esc(DAY_NAME[d.key])} <span>${esc(d.title)}</span></h4>
          ${d.blocks.map(b => `
            <table class="block pg-block"><caption>${esc(b.name)}</caption>
              ${b.exercises.map((ex, i) => `<tr>
                <td>${/^Block /.test(b.name) ? `<b class="pg-tag">${esc(b.name.slice(6) + (i + 1))}</b> ` : ''}${esc(ex.name)}
                  ${ex.alternates || ex.rest ? `<div class="mono pg-meta">${[ex.rest && 'Rest ' + ex.rest, ex.alternates && 'Alt: ' + ex.alternates].filter(Boolean).map(esc).join(' &nbsp;•&nbsp; ')}</div>` : ''}</td>
                <td class="mono">${esc(presc(ex))}</td></tr>`).join('')}
            </table>`).join('')}
        </div>`).join('')}
      </div>`;
  }

  window.bnbProgramGeneratorOnShown = draw;
  window.bnbBuildProgram = build;   // for testing from the console
  draw();
})();
