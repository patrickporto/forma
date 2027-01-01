// Only fixed editorial guidance enters the system message. The brief stays in user data.
export function videoDirection(brief: string) {
  const s = brief.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const continuous =
    /plano[- ]sequencia|sem cortes?|tomada unica|plano (unico|continuo)|one[- ](take|shot)|single (take|shot)|uncut|no cuts?|continuous shot/.test(
      s,
    );
  const quiet =
    /contemplativ|meditativ|seren[oa]|tranquil|calm|slow cinema|relax/.test(s);
  const silent =
    /sem (som|audio)|\bmudo\b|animacao muda\b|silencios|silent|muted|no (sound|audio)/.test(
      s,
    );
  const guide = [
    "For video prompts and storyboards only, respect the requested style, duration, reference identity and camera constraints. Keep edits local and upscales faithful. Choose only 1–3 compatible techniques. Describe concrete timed action, framing and end state in each prompt. Treat frame counts as creative targets, never claim precise postproduction or invent source timings. No music.",
    "At 24 fps use 124, 243 or 362 frames per generated clip. Stage shorter beats inside a clip. For storyboards distribute the arc across clips and carry the last pose, light and motion into the next opening.",
  ];
  if (continuous || quiet) {
    guide.push(
      continuous
        ? "Keep one uninterrupted take. Build change through blocking, focus or light."
        : "Protect long holds, natural breaths and subtle changes.",
    );
  } else {
    guide.push(
      "For fast shorts open in motion on the strongest glimpse, skip greetings and fades, cut before 1.5s without replaying the peak. After 2–3 similar beats vary one element around 3s (angle, insert or color). Alternate the interruption.",
      "Keep the next focus within 10% of the previous position. Cut mid-action with 2–4 frames of shared movement, same direction and a 30° angle change, or hard match-cut silhouettes at identical center and size.",
      "For escalation shorten setups as stakes grow, ending within 2s of the peak. For emotional beats show a close reaction about 0.5s after impact, hold 1–2s then return. Hands can substitute for a face.",
    );
    if (/whip|panoramica rapida|transic|montage|montagem/.test(s))
      guide.push(
        "For a whip pan move both shots the same way, 6 frames each side, cutting at peak directional blur.",
      );
    if (
      /fala|dialog|narra|speech|talk|podcast|entrevista|interview|punch.in/.test(
        s,
      )
    )
      guide.push(
        "Trim fillers and idle gaps over 0.3s, leaving 2–3 frames of breath and one pause before the key line. Alternate 100/112% crops to mask jumps. Punch in to 130% over 6 frames on one key word, hold until the cut.",
      );
    if (!silent)
      guide.push(
        "Only across scene changes with audio enabled, lead with the next motivated sound by 8–12 frames with a 4-frame fade. With supplied beat markers cut one frame before strong beats, holding two bars before a drop.",
      );
  }
  if (
    !/camera (fixa|estatica)|locked.off|static camera|sem zoom|no zoom/.test(s)
  )
    guide.push(
      "For tension on holds over 3s ease a slow push from 100% to 125% throughout, or pull away for isolation. Keep one direction.",
    );
  if (
    /mister|suspense|reveal|revela|curios|gancho|hook|short|reel|tiktok|surpres|surprise/.test(
      s,
    )
  )
    guide.push(
      "For mystery pose one visual question within 3s, hint twice if time allows and answer in the final 15%.",
    );
  if (/countdown|contagem regressiva|desafio|challenge/.test(s))
    guide.push(
      "Count down actual remaining steps and deliver the result at zero." +
        (silent ? "" : " If audio is enabled raise each tick one semitone."),
    );
  if (
    /impact|\bacao\b|\baction\b|batida|colis|pancada|luta|fight|speed ramp|esporte|sport/.test(
      s,
    )
  )
    guide.push(
      "For one decisive impact freeze contact 3 frames, then damp shake from 20px to zero over 12 frames with dust or recoil." +
        (silent ? "" : " If audio is enabled align a low thud to contact.") +
        " Only for verified 60+ fps source footage ease speed 300% to 35% at peak and back. Keep 24 fps footage at native speed.",
    );
  if (
    /legenda|caption|karaoke|subtitle/.test(s) &&
    !/sem legendas?|no (captions|subtitles)/.test(s)
  )
    guide.push(
      "For requested karaoke captions use 1–3 spoken words in bold sans at 62% height, bottom 20% clear. Highlight only the current word yellow at 112% using actual word timings.",
    );
  if (/sticker|adesivo|icone|icon|titulo|title|motion graphics/.test(s))
    guide.push(
      "For playful graphic entrances animate scale 0/112/97/100% at frames 1/5/10/14, settling rotation from 6° to zero." +
        (silent ? "" : " With audio enabled pop on frame one."),
    );
  if (/loop|ciclic|repeticao infinita/.test(s))
    guide.push(
      "For a seamless loop match final position, scale, color and movement to the opening without an outro." +
        (silent
          ? ""
          : " With audio enabled plan a 6-frame crossfade across the seam."),
    );
  return guide.join("\n");
}
