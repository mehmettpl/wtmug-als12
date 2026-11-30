const OCR = (function () {
  let worker = null;

  async function getWorker(onStatus) {
    if (worker) return worker;
    if (typeof Tesseract === "undefined") {
      throw new Error("Tesseract.js yüklenemedi. İnternet bağlantınızı kontrol edin.");
    }
    onStatus && onStatus("OCR motoru hazırlanıyor…");

    // Logger ile ilerleme
    const logger = (m) => {
      if (!onStatus) return;
      if (m.status === "loading language traineddata") {
        const pct = m.progress ? Math.round(m.progress * 100) : 0;
        onStatus(`Dil verisi yükleniyor (%${pct})…`);
      } else if (m.status === "initializing api") {
        onStatus("OCR motoru başlatılıyor…");
      } else if (m.status === "recognizing text") {
        const pct = m.progress ? Math.round(m.progress * 100) : 0;
        onStatus(`Metin okunuyor (%${pct})…`);
      }
    };

    try {
      worker = await Tesseract.createWorker("tur", 1, { logger });
    } catch (e) {
      console.warn("Türkçe dil verisi yüklenemedi, İngilizce deniyorum:", e);
      worker = await Tesseract.createWorker("eng", 1, { logger });
    }
    return worker;
  }

  async function recognize(file, onStatus) {
    if (!file) throw new Error("Dosya seçilmedi.");
    const w = await getWorker(onStatus);
    const { data } = await w.recognize(file);
    return data.text || "";
  }

  function parse(text) {
    const raw = (text || "").replace(/\r/g, "");
    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);

    // Okul No: 3–10 haneli sayı
    let okulNo = "";
    for (const line of lines) {
      const m = line.match(/\b\d{3,10}\b/);
      if (m) { okulNo = m[0]; break; }
    }

    // Ad Soyad: 2–5 kelime, sadece harf + boşluk
    const etiketler = new Set([
      "T.C.", "TC", "KİMLİK", "KIMLIK", "NO", "NUMARA",
      "ADI", "SOYADI", "ADI SOYADI", "OKUL", "OKUL NO",
      "ÖĞRENCİ", "OGRENCI", "KART", "KART NO", "TÜRKİYE", "TURKIYE",
    ]);
    let adSoyad = "";
    for (const line of lines) {
      if (/\d/.test(line)) continue;
      const temiz = line.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü\s.]/g, "").replace(/\./g, "").trim();
      if (temiz.length < 5) continue;
      if (etiketler.has(temiz.toLocaleUpperCase("tr-TR"))) continue;

      const kelimeler = temiz.split(/\s+/).filter(Boolean);
      if (kelimeler.length >= 2 && kelimeler.length <= 5) {
        adSoyad = kelimeler
          .map((w) => w.charAt(0).toLocaleUpperCase("tr-TR") + w.slice(1).toLocaleLowerCase("tr-TR"))
          .join(" ");
        break;
      }
    }

    return { okulNo, adSoyad, rawText: raw };
  }

  return { recognize, parse };
})();
