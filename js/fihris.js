/* فهرس — the logic of a mushaf index: surahs, juz, hizb, quarters and pages, where a page falls, and what a typed
   name or number points to. No DOM, no network: give it the data file (data/mushaf-hafs-madani-604.json).
   Works as a <script> (window.Fihris), an ES/CommonJS module, in Node, and in any web framework. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Fihris = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const AR = "٠١٢٣٤٥٦٧٨٩", FA = "۰۱۲۳۴۵۶۷۸۹";
  /** Arabic-Indic digits for display: ar(12) → "١٢" */
  const ar = (v) => String(v).replace(/\d/g, (d) => AR[d]);
  /** Western digits from any digits the reader typed: toLatin("٤٢") → "42" */
  const toLatin = (s) => String(s).replace(/[٠-٩]/g, (d) => AR.indexOf(d)).replace(/[۰-۹]/g, (d) => FA.indexOf(d));
  const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  /** What readers commonly type differently: diacritics, hamza seats, alif forms, ta marbuta, alif maqsura. */
  const fold = (s) => String(s).replace(MARKS, "").replace(/[أإآٱ]/g, "ا").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "").replace(/ى/g, "ي").replace(/ة/g, "ه").trim();
  /** "٧ آيات"، "١١٠ آية": the count with the word as Arabic counts it (3–10 take the plural) */
  const ayat = (n) => `${ar(n)} ${n % 100 >= 3 && n % 100 <= 10 ? "آيات" : "آية"}`;
  const QUARTER = ["", "مطلع الحزب", "ربع الحزب", "نصف الحزب", "ثلاثة أرباع الحزب"];
  const cmpKey = (a, b) => { const [s1, a1] = a.split(":").map(Number), [s2, a2] = b.split(":").map(Number); return s1 - s2 || a1 - a2; };

  function create(data) {
    if (!data || !data.surahs || !data.pages) throw new Error("Fihris: the data file is missing or incomplete");
    const bySurah = new Map(data.surahs.map((s) => [s.n, s])), byPage = new Map(data.pages.map((p) => [p.page, p]));
    const first = data.first || 1, last = data.last || data.pages.length;
    const surahName = (n) => { const s = bySurah.get(+n); return s ? "سورة " + s.name : ""; };

    /** Where a page falls: its surahs, juz, hizb and quarter, and the division entries that hold it. */
    function where(page) {
      const p = byPage.get(+page); if (!p) return null;
      const rub = data.rub.filter((r) => r.page <= p.page).pop() || data.rub[0];
      return { page: p.page, surahs: p.surahs.map((n) => bySurah.get(n)), first: p.first, last: p.last, juz: p.juz, hizb: p.hizb, rub,
        title: `الصفحة ${ar(p.page)}`, line: `${p.surahs.map(surahName).join("، ")} · الجزء ${ar(p.juz)} · الحزب ${ar(p.hizb)}` };
    }
    /** The surahs in the juz they begin in: [{juz, surahs:[...], continues: {surah, ayah} | null}] */
    function surahsByJuz() {
      return data.juz.map((j) => {
        const [s, a] = j.ayah.split(":").map(Number);
        return { juz: j, surahs: data.surahs.filter((x) => x.juz === j.n), continues: a > 1 ? { surah: bySurah.get(s), ayah: a } : null };
      });
    }
    /** The quarters of a hizb, the first being the hizb's own opening. */
    const quarters = (hizb) => data.rub.filter((r) => r.hizb === +hizb);
    const quarterName = (r) => QUARTER[r.q] || "";
    /** "سورة البقرة ﴿الم ذلك…﴾": the opening of a division by the surah and its first words (n words, default 5). */
    function opening(d, n) {
      const [s] = d.ayah.split(":"), w = (d.opening || "").replace(/ …$/, "").split(" ").filter(Boolean);
      if (!w.length) return surahName(s);
      const k = n || 5;
      return `${surahName(s)} ﴿${w.slice(0, k).join(" ")}${w.length > k || / …$/.test(d.opening) ? "…" : ""}﴾`;
    }

    /** What a typed text points to: a page, surah, juz, hizb or quarter by number, or a surah by name.
        "٤٢" → the page, then the surah, the hizb (the juz when ≤30); "جزء ٣" or "حزب 5" or "ص 100" or "ربع 17" → that one;
        "البقره" or "بقرة" → the surah; "سيقول السفهاء" → the quarter it opens (from the start of its opening, three letters at least, spaces and alifs aside). Each result: {kind, n, title, sub, page, ayah}. */
    function places(text) {
      const q = fold(toLatin(text)), out = [];
      const m = /^(سوره|السوره|جز|الجز|جزء|الجزء|حزب|الحزب|ربع|الربع|صفحه|الصفحه|ص)?\s*(\d{1,3})$/.exec(q);
      const sur = (s) => out.push({ kind: "surah", n: s.n, title: "سورة " + s.name, sub: `${s.place} · ${ayat(s.ayahs)} · الصفحة ${ar(s.page)}`, page: s.page, ayah: s.n + ":1" });
      if (m) {
        const n = +m[2], kind = (m[1] || "").replace(/^ال/, "").replace(/ء$/, "");
        const any = !kind, is = (k) => any || kind === k;
        if (is("صفحه") || kind === "ص") if (n >= first && n <= last) out.push({ kind: "page", n, title: `الصفحة ${ar(n)}`, sub: where(n).line, page: n, ayah: byPage.get(n).first });
        if (is("سوره") && bySurah.has(n)) sur(bySurah.get(n));
        [["hizb", "حزب", "الحزب "], ["juz", "جز", "الجزء "]].forEach(([t, k, name]) => {
          const d = is(k) && data[t].find((x) => x.n === n);
          if (d) out.push({ kind: t, n, title: name + ar(n), sub: `${opening(d)} · الصفحة ${ar(d.page)}`, page: d.page, ayah: d.ayah });
        });
        if (kind === "ربع") { const r = data.rub[n - 1]; if (r) out.push({ kind: "rub", n, title: `الربع ${ar(n)}: ${quarterName(r)} ${ar(r.hizb)}`, sub: `${opening(r)} · الصفحة ${ar(r.page)}`, page: r.page, ayah: r.ayah }); }
        return out;
      }
      const name = q.replace(/^(سوره|السوره)\s+/, ""), bare = (t) => fold(t).replace(/^ال/, "");
      if (name.length >= 2) data.surahs.filter((s) => fold(s.name).includes(name) || (name.replace(/^ال/, "").length >= 2 && bare(s.name).includes(name.replace(/^ال/, "")))).slice(0, 8).forEach(sur);
      else if (name) data.surahs.filter((s) => fold(s.name) === name).forEach(sur);   // «ص»، «ق»، «ن»: a surah of one letter, by its whole name
      // a quarter (and so a hizb or juz) by its opening words, as huffaz know them: «سيقول السفهاء». From the start of the opening; spaces and alifs aside («يا أيها» is «ياأيها» in the text).
      const key = (t) => t.replace(/[ \t\n\r\u00A0ا]/g, ""), qk = key(q);
      if (qk.length >= 3) data.rub.filter((r) => key(fold((r.opening || "").replace(/ …$/, ""))).startsWith(qk)).slice(0, 8)
        .forEach((r) => out.push({ kind: "rub", n: r.n, title: `${r.q === 1 ? "الحزب" : quarterName(r)} ${ar(r.hizb)} · الجزء ${ar(r.juz)}`, sub: `${opening(r)} · الصفحة ${ar(r.page)}`, page: r.page, ayah: r.ayah }));
      return out;
    }
    /** The page an ayah is on ("2:255" → 42). */
    function pageOf(key) { let pg = first; data.pages.forEach((p) => { if (cmpKey(p.first, key) <= 0) pg = p.page; }); return pg; }
    /** A page number from what the reader typed, or 0 when it is not a page of this mushaf. */
    const pageFrom = (text) => { const n = Math.round(+toLatin(text).replace(/[^0-9]/g, "")); return n >= first && n <= last ? n : 0; };

    return { data, first, last, ayat, where, surahsByJuz, quarters, quarterName, opening, places, pageOf, pageFrom, surahName,
      surah: (n) => bySurah.get(+n), juz: (n) => data.juz[n - 1], hizb: (n) => data.hizb[n - 1], rub: (n) => data.rub[n - 1] };
  }
  return { create, ar, ayat, toLatin, fold, version: "1.0.0" };
});
