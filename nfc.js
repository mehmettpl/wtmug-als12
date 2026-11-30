const NFC = (function () {
  let reader = null;
  let abortController = null;
  let scanning = false;

  function isSupported() {
    return "NDEFReader" in window;
  }

  function isSecure() {
    return (
      location.protocol === "https:" ||
      location.hostname === "localhost" ||
      location.hostname === "127.0.0.1"
    );
  }

  async function start(onUid, onStatus) {
    if (!isSecure()) {
      onStatus && onStatus("Web NFC için HTTPS gerekir.", "error");
      return false;
    }
    if (!isSupported()) {
      onStatus && onStatus(
        "Bu tarayıcı Web NFC desteklemiyor. Android + Chrome gerekir. Manuel girişi kullanabilirsiniz.",
        "warn"
      );
      return false;
    }

    stop();

    try {
      reader = new NDEFReader();
      abortController = new AbortController();

      reader.onreading = (event) => {
        const uid = event.serialNumber;
        console.log("[NFC] Kart okundu:", uid);
        if (uid && typeof onUid === "function") onUid(uid);
        else onStatus && onStatus("Kart UID'si okunamadı.", "warn");
      };
      reader.onreadingerror = () => {
        onStatus && onStatus("NFC okuma hatası. Kartı yaklaştırıp tekrar deneyin.", "warn");
      };

      await reader.scan({ signal: abortController.signal });
      scanning = true;
      onStatus && onStatus("📡 Tarama aktif. Kartınızı telefonunuza yaklaştırın.", "ok");
      return true;
    } catch (err) {
      console.error("[NFC] Başlatma hatası:", err);
      onStatus && onStatus("NFC başlatılamadı: " + err.message, "error");
      stop();
      return false;
    }
  }

  function stop() {
    if (abortController) {
      try { abortController.abort(); } catch (e) {}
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

  return { isSupported, isSecure, start, stop, isActive };
})();
