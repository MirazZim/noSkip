// What to do with a Pomodoro break, and why it helps. Each tip names the
// research behind it where there is a specific study; keep claims modest.

export interface RestTip {
  title: string;
  action: string;          // what to do, in one or two sentences
  why: string;             // the science, in plain words
  long?: boolean;          // needs a long break
}

export const REST_TIPS: RestTip[] = [
  {
    title: "Do nothing, on purpose",
    action: "Sit back, close your eyes and let your mind wander. No phone, no reading.",
    why: "During quiet rest your brain replays what you just practised. An NIH study (Buch et al., 2021) found this replay running about 20× faster during short breaks, and it predicted how much of the skill was locked in.",
  },
  {
    title: "Look far away",
    action: "Look out of a window at something at least 6 m away for 20 seconds or more, then blink slowly a few times.",
    why: "Screen work keeps the focusing muscle in your eye contracted. Looking into the distance lets it relax. You also blink far less while staring at a screen, and slow blinks restore the tear film.",
  },
  {
    title: "Two sighs, then a slow breath out",
    action: "Breathe in through your nose, top up with a second short sniff, then breathe out slowly through your mouth. Repeat this 2–3 times.",
    why: "A long breath out slows your heart through the vagus nerve. In a Stanford study (Balban et al., 2023), five minutes a day of this \"cyclic sighing\" lowered breathing rate and lifted mood more than mindfulness meditation did.",
  },
  {
    title: "Get up and move",
    action: "Stand, walk around, take the stairs or stretch. Anything except sitting.",
    why: "Light movement raises your heart rate and blood flow, including to the brain. Breaking up long stretches of sitting is linked to better attention and mood afterwards.",
  },
  {
    title: "Leave your phone alone",
    action: "Don't check messages or feeds. For your brain, scrolling isn't rest.",
    why: "Scrolling keeps the same attention and decision circuits busy that you were just using. In one study (Kang & Kurtzberg, 2019), people who spent their break on their phone afterwards worked less efficiently and solved fewer problems than people who took other kinds of break.",
  },
  {
    title: "Drink some water",
    action: "Refill your glass and drink it slowly, away from your desk.",
    why: "Even mild dehydration, around 1–2% of body weight, is linked to poorer attention, more tiredness and a lower mood. The walk to refill your glass counts as movement too.",
  },
  {
    title: "Find something green",
    action: "Step outside, or look at trees, plants or the sky for a minute.",
    why: "According to attention restoration theory, nature holds your attention without effort (\"soft fascination\"). This lets the frontal brain networks you use to concentrate recover. Even brief views of nature have improved scores on attention tests.",
  },
  {
    title: "Walk outside",
    action: "Take a 10–15 minute walk outdoors in daylight, without headphones.",
    why: "In Stanford experiments (Oppezzo & Schwartz, 2014), people came up with more creative ideas while walking and just afterwards. Daylight also helps keep your body clock, and your alertness, on track.",
    long: true,
  },
  {
    title: "Rest deeply, but briefly",
    action: "Lie down or recline, close your eyes and slowly move your attention through your body, from your feet to your head.",
    why: "Deep rest with your eyes closed calms the stress response. Keep it under about 20 minutes: a longer nap can take you into deep sleep and leave you groggy (\"sleep inertia\").",
    long: true,
  },
  {
    title: "Eat something real",
    action: "Have a light snack such as fruit, nuts or yoghurt instead of something sugary.",
    why: "Your brain runs mostly on glucose. A steady snack avoids the spike and crash of sugary food, which can leave you sluggish for your next session.",
    long: true,
  },
];

/** Tips that suit a break of this kind. */
export const tipsFor = (phase: "short" | "long") => REST_TIPS.filter((t) => phase === "long" || !t.long);
