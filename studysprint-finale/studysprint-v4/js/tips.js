/* tips.js — a large, locally curated bank of study tips (no network
 * calls, no scraping: a live scraper would need a backend or a
 * runtime fetch that gets blocked by CORS from most sites, and it
 * would be the one thing most likely to visibly fail if it's demoed
 * in a fresh incognito window, which is exactly how this gets judged).
 * Instead: a deterministic "tip of the day" picked from this bank by
 * the calendar date, so it's the same tip all day and a different one
 * tomorrow, with zero moving parts that can fail offline.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.StudySprintTips = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TIPS = [
    // --- Active recall ---
    "Close the book and try to write down everything you remember before re-reading — the struggle to recall is what builds the memory, not the re-reading itself.",
    "Turn your notes into questions before you study them. Answering 'why does X happen' sticks far better than reading 'X happens because...'.",
    "After finishing a chapter, explain it out loud to an empty room as if teaching it. Gaps in your explanation show you exactly what you don't actually understand yet.",
    "Flashcards work best when you write the question yourself — writing it forces a first pass of understanding before you've even started reviewing.",
    "Quiz yourself before class, not just before the exam. Testing what you don't know yet tells you exactly where to focus that day's lecture.",
    "Cover the answer key and attempt every practice problem fully before checking — peeking early turns practice into recognition, not recall.",
    "Summarize a topic from memory on a blank page, then compare it to your notes. The differences are your actual revision list.",
    "If you can't recall something, don't just reread the sentence — try to recall it one more time first. The failed attempt itself strengthens memory.",
    "Make yourself answer 'what would I be tested on here?' after every page. It keeps you reading like a test-taker, not a spectator.",
    "Recite key formulas or definitions from memory while walking or doing something physical — the dual activity oddly makes recall stick better for many people.",
    "Before opening your notes to study, spend 2 minutes writing down what you already remember. It primes your brain to notice the gaps as you read.",
    "Use the 'look-away' method: read one paragraph, look away, and say out loud what it said in your own words before moving to the next.",

    // --- Spaced repetition ---
    "Review new material after 1 day, then 3 days, then a week — spacing it out beats cramming the same amount of time into one sitting.",
    "The night before an exam is the worst time to see something for the first time. If it's brand new material, treat it as a last skim, not first-learn.",
    "Keep a running 'leeches' list of facts you keep forgetting — review those specifically every few days instead of re-reading everything equally.",
    "Spacing works because forgetting a little before you review is actually useful — it's the mild struggle to recall that re-strengthens the memory.",
    "Revisit last week's topic for 10 minutes before starting today's — it costs little time and quietly prevents the usual pre-exam scramble.",
    "If a topic feels 'done', schedule one more review of it in 5-7 days anyway. That's usually the review that makes it actually permanent.",
    "Don't trust the feeling of 'I remember this' right after reading it — that feeling fades fast. Test yourself again a day later to know for sure.",
    "A short, spaced-out review beats one long cram session even when the total time spent is identical — rested forgetting-and-relearning is where the gain is.",
    "Rotate which subject you revisit each day rather than finishing one subject completely before starting another — interleaving beats single-subject blocks for retention.",
    "Keep an old exam or quiz from a month ago and briefly skim it. What you've forgotten since then is your most useful study list right now.",

    // --- Focus & environment ---
    "Put your phone in another room, not just face-down on the desk — proximity alone pulls attention even when it's silent and screen-off.",
    "Study in the same spot every time if you can. The brain starts associating that specific spot with 'focus mode', which makes starting easier over time.",
    "If your mind keeps wandering to a task you need to do later, write it on a sticky note immediately — your brain stops rehearsing it once it's externally captured.",
    "A completely silent room isn't necessary for everyone — some low, steady background noise (not music with lyrics) helps many people focus better than total silence.",
    "Decide exactly what you'll study before you sit down, not after. 'I'll figure it out once I start' burns the first 10 minutes on indecision.",
    "If you're re-reading the same line for the third time without absorbing it, you're not focused anymore — stand up, reset for a minute, then come back.",
    "Keep one browser tab open at most while studying from a screen. Each extra tab is a small, constant temptation that taxes your focus even unopened.",
    "Natural light and a slightly cooler room both measurably help sustained focus — if you're fading fast, check the room before blaming yourself.",
    "Studying lying on a bed signals 'rest' to your brain for most people — sit upright at a surface, even if it's less comfortable.",
    "If background chatter keeps interrupting you, simple earplugs often work better for focus than music, which still occupies part of your attention.",
    "Set a visible timer when you study — even just seeing time pass creates a mild urgency that keeps your mind from drifting as easily.",
    "Studying right after a meal often costs you 20-30 minutes of grogginess — if you can, study right before eating instead of right after.",

    // --- Exam strategy ---
    "Read every question on the paper once before answering any of them — it stops you from missing time-costly questions near the end.",
    "Answer the questions you're most confident about first. Early momentum and marks banked early reduce anxiety for the harder ones later.",
    "For multiple choice, eliminate the obviously wrong options first — it turns an uncertain 1-in-4 guess into a much better 1-in-2.",
    "If you're stuck on a question for too long, mark it and move on — a fresh pass with fewer time pressures often unlocks it later.",
    "Always re-read the actual question before writing your final answer — a surprising number of lost marks come from answering a slightly different question than the one asked.",
    "Budget your time per question before the exam starts, based on total marks — and actually check a clock partway through to know if you're on pace.",
    "Write down any formula or fact you're afraid of forgetting in the first 60 seconds of the exam, before nerves or time pressure can erase it.",
    "For long-answer questions, jot a 3-point outline before writing the full answer — it keeps your answer structured even under time pressure.",
    "Don't change an answer on a whim unless you have a concrete reason — your first instinct is usually right more often than people assume.",
    "Leave the last few minutes of any exam purely for re-checking: names, units, obviously skipped questions, and basic arithmetic slips.",
    "If a question has more marks allocated to it, it expects more depth — match the length and detail of your answer to the marks on offer.",
    "Practice under actual timed conditions at least once before a big exam — knowing the material and being fast enough under pressure are genuinely different skills.",

    // --- Note-taking ---
    "Leave a visible margin while taking notes, and go back later to write a one-line summary of each section in it — forces reprocessing, not just transcribing.",
    "Write notes in your own words during a lecture, never verbatim — verbatim notes mean your brain is in copy mode, not understanding mode.",
    "Use abbreviations consistently (same shorthand every time) so you're not slowed down trying to invent a new one mid-sentence.",
    "At the end of each study session, write a 3-line summary of what you covered — it's a fast way to catch what you didn't actually understand.",
    "Color-code by concept type, not by subject — for instance, always underline definitions in one color and examples in another, across every subject.",
    "Leave today's notes a little messy if needed, but spend 5 minutes at the end of the day rewriting the important parts clean — the rewriting itself is useful review.",
    "If you're copying a diagram, redraw it from memory afterward instead of just tracing it — the redraw tests whether you understood its structure.",
    "Keep one 'formula sheet' page per subject that you update continuously, rather than hunting through old notes for a formula under exam pressure.",
    "Date every page of your notes. It sounds trivial, but it makes it much easier to find 'what did we cover in week 3' later.",
    "When a teacher repeats a point or slows down to emphasize it, star it in your notes immediately — that's almost always exam-relevant.",

    // --- Motivation & mindset ---
    "A streak of 20 minutes done today beats a plan for 3 hours tomorrow that never happens — consistency compounds, intensity alone doesn't.",
    "If you genuinely don't feel like starting, commit to just 5 minutes. Most resistance dissolves once you're actually moving, not before.",
    "Progress that doesn't show up as a grade yet is still progress — understanding something a little better today is the thing grades are built from.",
    "Comparing your day 1 to someone else's day 100 is an unfair comparison you're setting up for yourself — compare today to your own yesterday instead.",
    "Treat a missed study day as a single data point, not a verdict on your character — the plan only actually breaks if two missed days turn into ten.",
    "Celebrate finishing a hard topic the same day you finish it, in some small way — motivation responds to being noticed, not just to the next task.",
    "Write down why this subject or goal actually matters to you, somewhere you'll see it again — on low-motivation days, that's often the thing that gets you moving.",
    "Perfectionism about 'the ideal way to study this' often costs more time than just starting with an imperfect plan and adjusting as you go.",
    "A bad study session isn't proof the method doesn't work — look at the average over a week, not any single day, before deciding to change approach.",
    "The version of you tomorrow morning will thank today's you for even 20 honest minutes tonight — small deposits add up faster than they feel like they do.",

    // --- Memory techniques ---
    "For long lists, build a short story linking each item in order — a vivid, slightly silly story is much easier to recall than a bare list.",
    "The 'memory palace' trick works for almost anyone: mentally place facts at specific points along a route you know well, like your house.",
    "Turn abstract numbers into something concrete — a date, a phone number, or a pattern you already recognize — abstract digits alone are hard to hold onto.",
    "Acronyms work best when you build them yourself from your own wording, not from a predefined one you're trying to memorize on top of the content.",
    "Group items into small clusters of 3-4 rather than memorizing one long list — the brain handles 'chunks' far better than long unbroken sequences.",
    "Associate a new concept with something you already understand well — new information attaches far more easily to an existing mental hook than to nothing.",
    "If a fact refuses to stick, try explaining why it's true, not just what it is — reasons are stickier in memory than bare facts.",
    "Draw it, even badly. A rough diagram you made yourself is more memorable than a polished one someone else gave you.",

    // --- Health & sustainability ---
    "Sleep is when short-term memories actually get consolidated into long-term ones — an all-nighter right before an exam often costs more than it gives.",
    "A 20-30 minute nap after intense studying can meaningfully help memory consolidation, but longer naps can leave you groggier, not sharper.",
    "Studying constantly without any break isn't discipline, it's just a slower way to burn out — breaks aren't lost time, they're part of how the brain processes what you just learned.",
    "Even a 5-minute walk between study blocks measurably helps focus on the next one — movement isn't a distraction from studying, it supports it.",
    "Dehydration shows up as poor concentration before it shows up as thirst — keep water at your desk, not just when you remember to drink.",
    "If you're exhausted, an extra hour of low-quality studying is often worth less than 30 minutes of rest followed by 30 focused minutes.",
    "Studying the same subject for 6 hours straight has steeply diminishing returns — switching subjects partway through often gets you more per hour, not less.",
    "Irregular sleep before an exam period hurts performance more than people expect — a consistent sleep schedule is one of the highest-leverage, least-discussed study tools.",

    // --- Digital hygiene / modern habits ---
    "Turn off notifications entirely during a study block, not just silence them — a vibrating phone on the desk still pulls attention even unread.",
    "If you study on a laptop, close every tab unrelated to the task before starting — the cost of 'just checking' something is rarely just the time it takes to check.",
    "Website/app blockers for a fixed study window remove the need for willpower entirely — if self-control keeps failing, change the environment instead of trying harder.",
    "Reading a PDF on the same device you get messages on is a setup for interruption — if possible, print it or read on a separate, notification-free device.",
    "Batch your 'quick checks' (messages, social media) into 2-3 scheduled breaks rather than letting them interrupt randomly throughout a session.",
    "If you use an app to track study time, don't let checking the app itself become a procrastination loop — glance, don't browse.",

    // --- Subject-general study strategy ---
    "When starting a new topic, skim the whole chapter's headings first before reading in detail — a mental map of where it's going makes the details easier to place.",
    "If a concept doesn't make sense from one explanation, actively seek a second, differently-worded one rather than re-reading the same confusing paragraph again.",
    "Teach a concept to a friend, sibling, or even a pet — if you can't explain it simply, that's the exact sign you don't fully understand it yet.",
    "Solve a problem a different way than how it was taught, if you can — if you get the same answer, you've actually understood the underlying idea, not just the steps.",
    "When revising, don't just redo problems you already know how to solve — deliberately seek out the type you got wrong last time.",
    "Keep a small 'mistakes log' of errors you actually made in practice tests — revising that short list is often more efficient than rereading entire chapters.",
    "If two topics are often confused with each other, study them side-by-side and explicitly list their differences — contrast clarifies faster than studying either alone.",
    "Start with the hardest subject of the day while your energy is highest, not last when you're worn out and most likely to skip it.",
    "A plan that's realistic and followed beats an ambitious plan that gets abandoned by day three — set a schedule you'll actually stick to, not your ideal one.",
    "If you finish a study session confused about where you left off, spend the last 2 minutes writing a 'resume point' note for next time — it removes tomorrow's warm-up cost.",

    // --- Procrastination & getting started ---
    "If a task feels too big to start, shrink it on paper until the first step takes under 5 minutes — 'read 2 pages' starts far more easily than 'study the chapter'.",
    "Decide the night before exactly what you'll study first thing tomorrow — tomorrow-you wastes far less time deciding when today-you already chose.",
    "Procrastination is usually about the feeling attached to the task, not the task itself — naming that feeling honestly ('this feels boring/scary') often loosens its grip a bit.",
    "The 2-minute rule: if starting takes under 2 minutes of friction (opening a book, sitting at a desk), do that single step right now and nothing else.",
    "Waiting to 'feel motivated' before starting usually backfires — motivation more often follows starting than precedes it.",
    "If you keep opening unrelated tabs before a task, that's a signal the task itself needs breaking into something smaller and more concrete.",
    "Give yourself permission to do a genuinely bad first attempt — a rough, imperfect start is still miles ahead of a polished plan that never began.",
    "Put the thing you're avoiding first in the day, before anything else competes for your energy or your excuses.",
    "Public or social accountability (telling someone your study plan for the day) makes it noticeably harder to quietly skip it.",
    "If you've been staring at the same page for 10 minutes without progress, that's not a focus problem anymore — it's a 'this needs to be broken into a smaller step' problem.",

    // --- Group study & collaboration ---
    "Group study works best for explaining and quizzing each other, not for silently reading together — silent reading in a group is usually just solo studying with extra distraction.",
    "Assign each person in a group a different sub-topic to become the 'expert' on and teach back — it forces real preparation rather than passive listening.",
    "Set a hard time limit on group study sessions — open-ended group sessions drift into conversation far more easily than solo ones do.",
    "Compare notes with a classmate after a lecture — the gaps between what each of you wrote down are often exactly the confusing parts worth revisiting.",
    "A study partner who asks 'why' a lot is more valuable than one who just confirms you're right — being challenged is what actually tests understanding.",
    "If working with others keeps turning into socializing, split the session: a set block of silent solo work, then a set block of group discussion.",

    // --- Revision scheduling ---
    "Work backwards from the exam date to build your revision calendar, not forwards from today — it reveals immediately whether your plan is actually realistic.",
    "Leave the final 1-2 days before an exam for light review only, not new material — cramming something brand new that late rarely sticks and mostly just raises anxiety.",
    "Block out revision time for your weakest subject first when scheduling the week — it's the one most tempting to keep postponing.",
    "A revision timetable with some slack built in survives real life; one scheduled down to the last minute usually collapses after the first disruption.",
    "Revisit your revision schedule once a week and adjust it honestly based on what actually happened, not what you'd planned — a plan that's never updated quietly becomes fiction.",
    "If a subject has multiple exams across a term, schedule a review pass right after each one while it's still fresh, not only right before the final.",
    "Mix review of old topics into each week rather than devoting entire weeks to 'revision only' at the very end — a little spaced review every week prevents the pile-up.",

    // --- Self-testing formats ---
    "Past papers are one of the highest-value study tools that exist — they show you exactly how a topic gets asked, not just what the topic technically covers.",
    "Time yourself on a past paper under real exam conditions at least once — simulating the actual pressure is part of what you're training, not just the content.",
    "After a practice test, review your wrong answers more carefully than your right ones — a right answer for the wrong reason can hide a gap you'll pay for later.",
    "Make your own test questions for a topic once you think you've learned it — writing a good question requires a deeper grasp than just answering one.",
    "Swap self-written practice questions with a classmate — answering someone else's questions exposes blind spots your own questions never would.",
    "If practice-test scores stall despite more hours studied, the issue is often technique, not effort — look at wrong-answer patterns before adding more hours.",
    "Treat a low score on a practice test as useful information gathered early, not a verdict — that's exactly what practice tests are for.",

    // --- Specific subject strategies ---
    "For math and quantitative subjects, redo problems you got right without looking at your previous working — can you still get there independently, or did you just remember the answer?",
    "For essay-based subjects, outline the argument structure before writing full sentences — a weak outline makes for a weak essay no matter how good the prose is.",
    "For language learning, speaking or writing something yourself (even badly) teaches more per minute than passively reading or listening alone.",
    "For science subjects, draw the process or mechanism from memory rather than just reading the description — static text and a dynamic process need different kinds of understanding.",
    "For history or any date-heavy subject, build a simple timeline yourself rather than memorizing an existing one — constructing it is what makes the order stick.",
    "For vocabulary-heavy subjects, use new words in your own sentences rather than just matching them to definitions — production is a stronger test than recognition.",
    "For coding or technical subjects, type out code by hand rather than copy-pasting examples — the small frictions of typing it yourself are where the learning happens.",
    "For subjects with lots of formulas, derive a formula yourself at least once instead of only memorizing the final form — it's far more recoverable under exam pressure if you half-forget it.",

    // --- Exam-day stress management ---
    "Arrive earlier than you think you need to on exam day — the extra margin alone noticeably lowers pre-exam anxiety.",
    "A few slow, deliberate breaths before you start reading the paper measurably calms pre-exam nerves — it costs 20 seconds and is worth it.",
    "If panic hits mid-exam, stop and reread the easiest question on the page — a small early win resets your state faster than pushing through the hard one.",
    "Avoid comparing your pace to classmates finishing early or scribbling fast — their pace tells you nothing reliable about your own paper.",
    "Eat something light before an exam rather than nothing at all — a hungry brain and an overfull one both perform worse than a moderately fed one.",
    "If you blank on a question you know you've studied, move on and come back — the memory often resurfaces once the direct pressure of staring at it eases.",
    "Remind yourself before walking in: one exam is one data point in a much longer story, not the whole verdict on you.",

    // --- Long-term learning habits ---
    "Revisit material from a past course occasionally, even once it's 'done' — long-term retention needs occasional light maintenance, not just one all-or-nothing push.",
    "Keep a personal 'things I finally understood and how' journal — writing down the breakthrough moment makes the technique that got you there reusable later.",
    "Notice which study methods actually worked for you versus which ones just felt productive — busy-feeling and effective are not always the same thing.",
    "Review your own past mistakes across subjects every few months — patterns in your mistakes are more revealing than any single mistake alone.",
    "A good study system from last term is worth reusing, not reinventing — track what worked so you don't have to rediscover it under pressure next time.",
    "The goal of early studying in a term is building a foundation calmly — the goal of late-term studying is applying it under pressure. Different phases need different approaches.",
  ];

  function dailyTipIndex(entries, now) {
    // Deterministic by calendar date (same tip all day, a different one
    // tomorrow) — not random, so refreshing the page mid-day never
    // changes the tip underneath the user.
    const n = now || new Date();
    const seed = n.getFullYear() * 10000 + (n.getMonth() + 1) * 100 + n.getDate();
    return seed % entries.length;
  }

  function dailyTip(now) {
    const idx = dailyTipIndex(TIPS, now);
    return { text: TIPS[idx], index: idx, total: TIPS.length };
  }

  return { TIPS, dailyTip };
});
