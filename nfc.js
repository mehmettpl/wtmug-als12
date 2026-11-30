const NFC = (() => {
  let controller = null;
  let active = false;

  function isSupported() {
    return "NDEFReader" in window;
  }

  async function start(onUid, onError) {
    if (!isSupported()) {
      onError?.("Bu cihaz/tarayıcı Web NFC desteklemiyor. Android Chrome gerekir.");
      return false;
    }
    try {
      if (!controller) controller = new NDEFReader();
      controller.onreading = null;
      controller.onreadingerror = null;

      await controller.scan();

      controller.onreading = (event) => {
        const uid = event.serialNumber;
        if (uid) onUid?.(uid);
      };
      controller.onreadingerror = () => {
        onError?.("Kart okunamadı. Tekrar deneyin.");
      };
      active = true;
      return true;
    } catch (e) {
      onError?.("NFC başlatılamadı: " + e.message);
      return false;
    }
  }

  async function stop() {
    if (controller) {
      try { controller.onreading = null; controller.onreadingerror = null; } catch {}
    }
    active = false;
  }

  const isActive = () => active;

  return { isSupported, start, stop, isActive };
})();
