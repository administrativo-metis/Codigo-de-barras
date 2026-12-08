// Both scanners use the same lifecycle, including closing while permission is pending.
export function createCameraCapture({ preview, toggle, feedback, onCode, canStart = () => true }) {
  const video = preview.querySelector('video');
  const label = preview.querySelector('[role=status]');
  let capture = null;

  function render() {
    const active = Boolean(capture?.stream);
    const scanning = Boolean(capture?.controls);
    preview.classList.toggle('active', active);
    preview.classList.toggle('scanning', scanning);
    video.hidden = !active;
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(active));
      toggle.querySelector('span').textContent = capture ? 'Detener cámara' : 'Activar cámara';
    }
    if (scanning) label.textContent = 'Buscando código de barras…';
    else if (capture) label.textContent = 'Abriendo cámara…';
    else label.textContent = 'Cámara desactivada';
  }

  function stop() {
    const previous = capture;
    capture = null;
    previous?.controls?.stop();
    previous?.stream?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    render();
  }

  async function start(ignoredCode) {
    if (capture || !canStart()) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      feedback.textContent = 'La cámara requiere un navegador compatible y una conexión HTTPS. Puedes escribir el código.';
      return;
    }

    const current = {};
    capture = current;
    feedback.textContent = '';
    render();
    try {
      const { scanStream } = await import('./scanner.js');
      if (capture !== current) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (capture !== current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      current.stream = stream;
      for (const track of stream.getVideoTracks()) {
        track.addEventListener('ended', () => {
          if (capture !== current) return;
          stop();
          feedback.textContent = 'La cámara se desconectó. Puedes activarla de nuevo o escribir el código.';
        }, { once: true });
      }
      render();
      current.controls = await scanStream(stream, video, (code) => {
        if (capture !== current || code.length > 80) return;
        stop();
        void onCode(code);
      }, ignoredCode);
      if (capture === current) render();
      else current.controls.stop();
    } catch (error) {
      if (capture !== current) return;
      stop();
      feedback.textContent = error.name === 'NotAllowedError'
        ? 'Permite el acceso a la cámara desde el navegador o escribe el código.'
        : 'No se pudo iniciar la cámara. Revisa si está disponible o escribe el código.';
    }
  }

  toggle?.addEventListener('click', () => {
    if (capture) stop();
    else void start();
  });
  window.addEventListener('pagehide', stop);
  render();
  return { start, stop };
}
