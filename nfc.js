/**
 * Web NFC katmanı. Yalnızca Android + Chrome + HTTPS'de çalışır.
 * iOS desteklemez (isSupported() false döner).
 */
const NFC = (function () {
  let reader = null;
  let abortController = null;
  let scanning = false;

  function isSupported() {
    return "NDEFReader" in window;
  }

  /**
   * @param {(uid:string)=>void} onUid    Kart okunduğunda UID ile çağrılır
   * @param {(msg:string, type?:string)=>void} onStatus Durum mesajları
   * @returns {Promise<boolean>} başarılıysa true
   */
  async function start(onUid, onStatus) {
    if (!isSupported()) {
      onStatus &&
        onStatus(
          "Bu cihaz/tarayıcı Web NFC desteklemiyor (Android + Chrome gerekir).",
          "error"
        );
      return false;
    }
    if (location.protocol !== "https:" && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
      onStatus && onStatus("Web NFC için HTTPS gerekir.", "error");
      return false;
    }

    stop(); // önceki oturumu kapat

    try {
      reader = new NDEFReader();
      abortController = new AbortController();

      reader.onreading = (event) => {
        const uid = event.serialNumber;
        if (uid && typeof onUid === "function") {
          onUid(uid);
        } else {
          onStatus && onStatus("Kart UID'si okunamadı. Tekrar deneyin.", "warn");
        }
      };
      reader.onreadingerror = () => {
        onStatus && onStatus("NFC okuma hatası. Kartı daha yakın tutun.", "warn");
      };

      await reader.scan({ signal: abortController.signal });
      scanning = true;
      onStatus && onStatus("📡 NFC tarama başladı. Kartınızı okutun…", "ok");
      return true;
    } catch (err) {
      console.error("NFC start hatası:", err);
      onStatus && onStatus("NFC başlatılamadı: " + err.message, "error");
      stop();
      return false;
    }
  }

  function stop() {
    if (abortController) {
      try { abortController.abort(); } catch (e) { /* noop */ }
      abortController = null;
    }
    if (reader) {
      reader.onreading = null;
      reader.onreadingerror = null;
    }
    reader = null;
    scanning = false;
  }

  function isActive() { return scanning; }

  return { isSupported, start, stop, isActive };
})();