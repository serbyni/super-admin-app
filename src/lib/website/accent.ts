/**
 * Words of a café headline and which one is coloured (same rule as the café site): the word the
 * owner writes between *stars*, otherwise the last word (stars removed).
 */
export function accentWords(text: string): { word: string; accent: boolean }[] {
  const raw = text.split(/\s+/).filter(Boolean);
  const marked = raw.some((w) => /^\*.+\*[.,!?:;…]*$/.test(w));
  return raw.map((w, i) => {
    const m = /^\*(.+)\*([.,!?:;…]*)$/.exec(w);
    if (m) return { word: m[1] + m[2], accent: true };
    return {
      word: w.replace(/\*/g, ""),
      accent: !marked && i === raw.length - 1 && raw.length > 1,
    };
  });
}
