const OCR = (() => {
  let stream = null;
  let worker = null;

  async function startCamera(videoEl) {
    if (stream) return;
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    videoEl.srcObject = stream;
    await videoEl.play();
  }

  function stopCamera(videoEl) {
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    if (videoEl) videoEl.srcObject = null;
  }

  async function recognize(videoEl, onProgress) {
    if (typeof Tesseract === "undefined") {
      await loadTesseract();
    }
    if (!worker) {
      worker = await Tesseract.createWorker("tur+eng", 1, {
        logger: (m) => {
          if (m.status === "recognizing text" && onProgress) {
            onProgress(Math.round((m.progress || 0) * 100));
          }
        },
      });
    }
    const { data: { text } } = await worker.recognize(videoEl);
    return parseIdText(text);
  }

  function loadTesseract() {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      s.onload = resolve;
      s.onerror = () => reject(new Error("Tesseract yüklenemedi"));
      document.head.appendChild(s);
    });
  }

  function parseIdText(text) {
    const clean = (text || "").replace(/\s+/g, " ").trim();
    const noMatch = clean.match(/\b\d{5,12}\b/);
    const schoolNo = noMatch ? noMatch[0] : "";

    // T.C. / REPUBLIC OF TURKEY gibi satırları atla
    const lines = (text || "").split("\n").map(l => l.trim()).filter(Boolean);
    const skip = /(t\.?c\.?|türkiye|republic|kimlik|identity|soyad|surname|adı|given|doğum|birth|no)/i;
    const candidates = lines.filter(l => !skip.test(l) && l.length > 1);

    let firstName = "";
    let lastName = "";
    if (candidates.length >= 2) {
      // Basit yaklaşım: son iki anlamlı satırı ad-soyad kabul et
      firstName = candidates[candidates.length - 2];
      lastName = candidates[candidates.length - 1];
    } else if (candidates.length === 1) {
      firstName = candidates[0];
    }

    return { schoolNo, firstName, lastName };
  }

  async function terminate() {
    if (worker) { try { await worker.terminate(); } catch {} worker = null; }
  }

  return { startCamera, stopCamera, recognize, terminate };
})();
