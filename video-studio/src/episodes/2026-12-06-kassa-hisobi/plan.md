# Plan: kassa-hisobi (Shohjahon's script, 33 s)

| Scene | Time | Picture | On screen | Sound |
|---|---|---|---|---|
| 1 Problem | 0-5 | FOOTAGE s1: owner counting cash at night | "Kassada qancha pul bo'lishi kerak edi?" | tense bed, clock ticks, cash counting, VO 1 |
| 2 Confusion | 5-12 | FOOTAGE s2: calculator, frown, recount | "Hisob mos kelmayapti..." from 7.8 s | dialogue line, VO 2, cash counting |
| 3 Realization | 12-17 | FOOTAGE s3: push to tired face, looks at phone | (subtitles only) | VO 3, music turns confident at 16 s |
| 4 Solution | 17-26 | Phone: Sotuvlar / Bugun (Jami savdo, Cheklar) -> tap -> Kassa (Naqd 4 200 000) | "1 bosish. Aniq hisob." from 22.2 s | whoosh, tap, VO 4 |
| 5 Payoff | 26-31 | FOOTAGE s5: closes notebook, phone down, lights off (dip to black 30.2-30.5) | subtitles | VO 5 |
| 6 Logo | 31-33 | LogoEnd + "Kassa hisobini osonlashtiring." + CTA | | scan-beep |

Footage: set FOOTAGE in Episode.tsx once clips are in public/episodes/2026-12-06-kassa-hisobi/.
Voice: replace LINES/evenCaptions with captions.json from `npm run subs` once the voice exists.

## Self-review
Round 1 problems: subtitles unreadable over the light phone screen; "1 bosish" headline overlapped the phone;
scene 3 has no on-screen change for 5 s (fine once footage is in). Fixed: navy box behind subtitles (all
episodes), headline at 84 px, phone moved down.
Scores (animatic, footage pending): hook 7 (8+ with real footage in frame 0), readability 8, motion 8,
variety 7 (scene 3 relies on the footage push), brand 8, sound sync 8.
