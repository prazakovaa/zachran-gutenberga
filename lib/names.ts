// ─── Generátor knihovních jmen pro sólo hráče ────────────────────────────────
const ADJECTIVES = [
  "modrý", "zasněný", "mladý", "statečný", "chytrý", "milý", "tichý",
  "zvídavý", "tvořivý", "moudrý", "odvážný", "hravý", "laskavý",
  "bystrý", "klidný", "tajemný", "veselý", "pilný", "šikovný",
  "prozíravý", "nadaný", "zvědavý", "všímavý", "věrný", "romantický",
  "bledý", "ostrý",
];
const NOUNS = [
  "knihomol", "čtenář", "hrdina", "badatel", "písař", "knihovník",
  "strážce", "kronikář", "vypravěč", "učitel", "mág", "poutník",
  "hledač", "svědek", "stopař", "kartograf", "alchymista", "básník",
  "detektiv", "luštitel", "archivář", "průzkumník", "učenec", "myslivec",
];

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

export function generateName(): string {
  return `${pick(ADJECTIVES)}_${pick(NOUNS)}`;
}
