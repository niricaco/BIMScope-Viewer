// Pure helpers for CAD text: strips MTEXT formatting codes and maps %% control codes.

/** Plain text lines of an MTEXT / TEXT string (formatting codes removed). */
export function cleanCadText(raw: string, mtext = true): string[] {
  let s = raw ?? '';
  if (mtext) {
    s = s
      .replace(/\\\\/g, '\u0001') // escaped backslash
      .replace(/\\([{}])/g, '$1')
      .replace(/\\P/gi, '\n')
      .replace(/\\~/g, ' ')
      .replace(/\\[fFHCcQWATpPaA][^;\\]*;/g, '') // font, height, colour, oblique, width, tracking, align, paragraph
      .replace(/\\S([^;^/#]*)[/^#]([^;]*);/g, '$1/$2') // stacked fractions
      .replace(/\\[LlOoKk]/g, '')
      .replace(/[{}]/g, '')
      .replace(/\u0001/g, '\\');
  }
  s = s
    .replace(/%%[cC]/g, 'Ø')
    .replace(/%%[dD]/g, '°')
    .replace(/%%[pP]/g, '±')
    .replace(/%%[uUoO]/g, '')
    .replace(/%%(\d{3})/g, (_, n: string) => String.fromCharCode(parseInt(n, 10)));
  return s
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ''))
    .filter((l, i, a) => l.length > 0 || a.length > 1)
    .filter((l) => l.length > 0);
}
