# WidToday: care and daily support

These features are designed with grandparents in mind. Anyone can use them, for themselves or for someone they care for.

## Medicine Companion

- **People ask:** "Help me remember my medicines", "What do I take tonight?"
- **It does:** shows what to take, when, how, and whether with food. The person confirms with "Taken" or "Skipped". "Taken" is never chosen for them.
- **Where instructions come from:** each medicine records who prescribed it and when. The AI never creates or changes a dose, a time or an instruction. It can only show what was recorded.
- **Checked or not:** a medicine shows "Not checked yet" until a named person checks it, then shows who and when. Reminders run either way.
- **Refills:** it can remind someone before a medicine runs out.
- **Sharing:** private by default. The person can share one medicine, or all, with someone who helps, and stop at any time.

## Catch-up

Opening the app shows everything that came due while it was closed, at its original time. A dose confirmed late is recorded as late, not as on time. Taken, skipped, late and not confirmed are always kept separate.

Reminders and catch-up work even when the AI is unavailable. Reminders appear inside the app only.

## Appointments and doctor visits

- **Before:** date, place, who is going along, what to bring, and questions to ask, gathered from notes over the past weeks.
- **After:** what the doctor said, what changed, and the next visit. If a medicine changed, the person is asked to update it themselves.
- Someone who helps can be given the visit on their own calendar.

## Daily routines

A gentle shape for the day: morning walk, call with a friend, watering plants. Steps can be ticked or ignored. Nothing nags.

## Check-ins

A simple "How are you today?" at a chosen time, answered with one tap, a voice note, or not at all. The person decides who sees the answer, and whether someone is told if they haven't checked in.

## Family Connect

Large faces and one tap to send a voice message, hear one, or see what the family is doing. There is no reading voice for now; a voice note plays in the person's own voice.

## Emergency contacts and important information

- People to call, in order, with large buttons.
- Doctor, hospital, allergies, conditions and medicines on one clear page.
- A card about someone is always shown to them too, and they can change it.
- The person decides who in the family can see this page. It stays readable when the server can't be reached.

## Family events and updates

Birthdays, visits, news and photos, gathered in one calm place, with an easy way to reply.

## Interests

Gardening, cricket, old songs, crosswords, learning a language. Anything in Explore works here too, at the person's own pace.

## How it should feel

- Large text, strong contrast and few choices at a time.
- "Bigger words and buttons" is a choice on More, and is remembered. Buttons and pictures do most of the work, so little typing is needed.
- There is no reading voice for now.
- It supports independence. It never talks down to anyone, and it never reports on someone without their knowledge.
- "Make everything easier to read" works on any page.

## What this tells the private planning tools

Who relies on whom, for what, and how often: medicine collection, rides to appointments, daily calls. The planning tools use the duty, such as "Raj collects the medicine every month". They don't show health details unless the person chose to share them.

## What has been looked at, and what has not

- The medicines, check-ins, appointments, routines and emergency records have tests in `tests/server`.
- The care cards and the large-text parts were opened in a browser at 390 px, with the rest of the catalogue, on 17 December 2026.
- **Nothing here has been tried with the real AI since those cards were built**, and nothing has been tried on a real phone.
- The reading voice was deferred, so nothing offers to read a page aloud.
