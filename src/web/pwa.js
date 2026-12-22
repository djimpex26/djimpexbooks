/* Website only: lets it open without internet and be installed like an app. Skipped inside the Android and Windows apps. */
if (location.protocol === 'https:' && !window.Capacitor?.isNativePlatform?.() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline copy', e)));
}
/* iPhone and iPad: a home-screen app cannot download files, so files open in the share sheet (Save to Files, Print, WhatsApp). */
window.webShareFile = async (filename, blob) => {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  if (!ios || window.Capacitor?.isNativePlatform?.() || !navigator.canShare?.({ files: [file] })) return false;
  const share = async () => { try { await navigator.share({ files: [file], title: filename }); return true; } catch (e) { if (e.name === 'AbortError') return true; throw e; } };
  try { return await share(); } catch (e) { if (e.name !== 'NotAllowedError') return false; }
  // Making the file took too long for the first tap to count, so ask for one more tap.
  return new Promise(res => confirmBox(filename, 'The file is ready. Continue to save, print or send it.', 'Continue', () => share().then(res, () => res(false))));
};
