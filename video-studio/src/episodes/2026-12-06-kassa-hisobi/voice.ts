// The ElevenLabs takes (eleven_v4, 2026-12-06): narrator "Farrukh" bDJQcOh7Vzvk2j8eRgfy, owner's line
// "Xurshid John" IluxroSWBqNzncj4b13Q. Word timings come from ElevenLabs; `at` is where each line starts in
// the Reel (seconds). Audio files go to public/episodes/2026-12-06-kassa-hisobi/voice/<file>.

export type VoiceLine = { file: string; at: number; duration: number; words: [string, number, number][] };

export const VOICE: VoiceLine[] = [
  { file: "l1-dokon-yopildi.mp3", at: 0.5, duration: 3.04, words: [["Do'kon", 0, 0.4], ["yopildi.", 0.44, 1.28], ["Endi", 1.4, 1.6], ["kassani", 1.68, 2.16], ["sanash", 2.24, 2.48], ["kerak...", 2.56, 3.12]] },
  { file: "l2-bir-daqiqa.mp3", at: 5.2, duration: 3.36, words: [["Bir", 0.08, 0.24], ["daqiqa...", 0.32, 1.28], ["bu", 1.4, 1.52], ["pul", 1.84, 2], ["qayerga", 2.08, 2.48], ["ketdi?", 2.64, 3.36]] },
  { file: "l3-hisob-kitob.mp3", at: 8.8, duration: 4.88, words: [["Hisob-kitob", 0, 0.64], ["to'g'ri", 0.72, 0.96], ["kelmayapti.", 1.08, 2], ["Bir", 2.04, 2.16], ["joyda", 2.28, 2.48], ["xatolik", 2.52, 3.04], ["bor.", 3.16, 3.6], ["Lekin", 3.64, 4], ["qayerda?", 4.16, 4.96]] },
  { file: "l4-har-kuni.mp3", at: 14.4, duration: 3.2, words: [["Har", 0, 0.24], ["kuni", 0.32, 0.56], ["shu", 0.64, 0.8], ["holatni", 0.88, 1.36], ["boshdan", 1.4, 1.76], ["kechirish", 1.84, 2.32], ["shartmi?", 2.4, 3.2]] },
  // Spoken as "Bir kassa"; shown as "1kassa".
  { file: "l5-1kassa-bilan.mp3", at: 18.6, duration: 6.16, words: [["1kassa", 0, 0.56], ["bilan", 0.64, 0.8], ["bugungi", 0.88, 1.28], ["savdoni", 1.4, 1.92], ["va", 2, 2.24], ["kassada", 2.4, 2.88], ["aynan", 2.96, 3.2], ["qancha", 3.28, 3.68], ["pul", 3.76, 3.92], ["bo'lishi", 3.96, 4.28], ["kerakligini", 4.32, 4.96], ["bir", 5.04, 5.2], ["bosishda", 5.32, 5.6], ["ko'ring.", 5.68, 6.24]] },
  { file: "l6-kunning-oxirida.mp3", at: 27.4, duration: 3.44, words: [["Kunning", 0, 0.4], ["oxirida", 0.48, 0.96], ["taxmin", 1.04, 1.44], ["emas,", 1.68, 2.16], ["aniq", 2.24, 2.52], ["hisob", 2.56, 2.88], ["kerak.", 2.96, 3.52]] },
];

// Lines whose mp3 is not in public/episodes/2026-12-06-kassa-hisobi/voice/ yet. Their subtitles still show.
export const VOICE_MISSING: ReadonlySet<string> = new Set([]);
