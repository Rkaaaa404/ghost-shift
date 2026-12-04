# Playtest protocol

This protocol checks whether Ghost Shift teaches what it claims to teach: not to blame the loudest, latest alarm when an earlier, quieter signal started the failure. It has one main question:

> Does a first-time player blame the motor first, and do they get to the real cause (the jam) without help?

## Participants

- 3–5 people, ideally engineering students or anyone who has used a PLC or SCADA screen. Up to two can be non-engineers, as a check that the game is readable.
- Nobody who has seen the demo video, the README or the code.
- Sessions take about 20 minutes, in person or over a screen share.

## Consent

Read this aloud before you start:

> "This is a test of a game, not of you. I'll take notes on what you do and say, but I won't record your name, face or voice. You can stop at any time. Is it OK if I quote something you say, without your name?"

Note only their answer (yes or no) and a participant code (P1, P2, …). Store no names, emails or recordings.

## Setup

- Use the live site, https://ghostshift.rkaaaa.my.id, or the latest checkpoint build. Note the commit or deploy date.
- Use a desktop browser with the sound on, in a new private window so no saved progress is loaded.
- The observer starts a stopwatch when the player clicks Open on the cold open.

## Script

1. "You've just started your shift. Something went wrong on Line 3. Find out what really happened. Please think out loud."
2. **Don't help.** If they are stuck for 2 minutes, say: "What would you check next?" Record each prompt.
3. Stop when they get a **Supported** verdict, or at 15 minutes.
4. Ask the three questions below.

## Observer sheet (one per participant)

| Field | Record |
|---|---|
| Participant code | P_ |
| Engineering background | none / student / working |
| Build or deploy date | |
| First accusation (hypothesis) | H1 motor / H2 bearing / H3 jam / none |
| Did they accuse the motor first? | yes / no |
| Time to first accusation (mm:ss) | |
| Time to **Supported** (mm:ss), or "not solved" | |
| Number of wrong accusations | |
| Hints, leads or glossary opened (count) | |
| Observer prompts given (count) | |
| Witnesses questioned (which) | |
| Moments of confusion (time + what) | |
| Bugs seen (time + what) | |

## Three questions after the game

1. "In one sentence, what caused the line to stop?" Check whether they name the jam, and whether they say it came before the overheating.
2. "What was the most confusing moment?"
3. "Would you use something like this to practise finding root causes? Why or why not?" On a scale of 1–5.

## Results

Summarize the sessions in `docs/playtest/results.md`:

- A per-participant table, using codes only.
- Totals: how many accused the motor first, the median time to Supported, the share solved without prompts, and the mean rating for question 3.
- Up to three quotes, from participants who agreed to be quoted.
- Each confusion or bug you saw, recorded as a fix task with the spec and task it maps to.
