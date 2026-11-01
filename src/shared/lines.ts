// A line for the day under the clock: a sentence to start on, the same all
// day, picked from a list kept here (no network, nothing sent anywhere). Off
// unless the user turns it on.

/** One sentence, and who said it (or nothing, for a proverb). */
export interface Line {
  text: string
  by?: string
}

/**
 * A small list, not a quote site: each line is short enough to read at a
 * glance under the clock, and the set is fixed so the day's line never
 * changes under the user mid-day.
 */
export const LINES: readonly Line[] = [
  { text: '吾生也有涯，而知也无涯。', by: '庄子' },
  { text: '不积跬步，无以至千里。', by: '荀子' },
  { text: '知之为知之，不知为不知，是知也。', by: '孔子' },
  { text: '行到水穷处，坐看云起时。', by: '王维' },
  { text: '人生天地之间，若白驹之过隙，忽然而已。', by: '庄子' },
  { text: '博学之，审问之，慎思之，明辨之，笃行之。', by: '《中庸》' },
  { text: '长风破浪会有时，直挂云帆济沧海。', by: '李白' },
  { text: '纸上得来终觉浅，绝知此事要躬行。', by: '陆游' },
  { text: '问渠那得清如许？为有源头活水来。', by: '朱熹' },
  { text: '山重水复疑无路，柳暗花明又一村。', by: '陆游' },
  { text: '苟日新，日日新，又日新。', by: '《大学》' },
  { text: '合抱之木，生于毫末；九层之台，起于累土。', by: '老子' },
  { text: '尽信书，则不如无书。', by: '孟子' },
  { text: '君子求诸己，小人求诸人。', by: '孔子' },
  { text: '海纳百川，有容乃大。', by: '林则徐' },
  { text: '为学日益，为道日损。', by: '老子' },
  { text: '志不立，天下无可成之事。', by: '王阳明' },
  { text: '路漫漫其修远兮，吾将上下而求索。', by: '屈原' },
  { text: '工欲善其事，必先利其器。', by: '孔子' },
  { text: '勿以恶小而为之，勿以善小而不为。', by: '刘备' },
  { text: '天行健，君子以自强不息。', by: '《周易》' },
  { text: '疑今者察之古，不知来者视之往。', by: '《管子》' },
  { text: '读书百遍，其义自见。', by: '《三国志》' },
  { text: '静以修身，俭以养德。', by: '诸葛亮' },
  { text: '穷则变，变则通，通则久。', by: '《周易》' },
  { text: '三人行，必有我师焉。', by: '孔子' },
  { text: '流水不腐，户枢不蠹。', by: '《吕氏春秋》' },
  { text: '临渊羡鱼，不如退而结网。', by: '《汉书》' },
  { text: '靡不有初，鲜克有终。', by: '《诗经》' },
  { text: '不患人之不己知，患不知人也。', by: '孔子' },
  { text: '形而上者谓之道，形而下者谓之器。', by: '《周易》' },
]

/**
 * The line for a day: the same all day, whichever line the date picks, and
 * a different one the next day, without anything stored.
 */
export function lineOfDay(lines: readonly Line[], day: string): Line | null {
  if (lines.length === 0) return null
  // The date as a number of days, so a leap year or a month's end is no special case.
  const [year, month, date] = day.split('-').map(Number)
  const days = Math.floor(Date.UTC(year, (month || 1) - 1, date || 1) / 86_400_000)
  return lines[((days % lines.length) + lines.length) % lines.length]
}

/** A line as the page shows it: the sentence, and who said it after it. */
export function lineLabel(line: Line): string {
  return line.by ? `${line.text} ——${line.by}` : line.text
}
