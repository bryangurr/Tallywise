const params = new URLSearchParams(window.location.search);
const code = params.get('code')?.toUpperCase();
if (code && /^[A-Z2-9]{6,12}$/.test(code)) {
  document.querySelector('#code').textContent = code;
  const open = document.querySelector('#open');
  open.href = `tallywise://join?code=${encodeURIComponent(code)}`;
  open.hidden = false;
  const copy = document.querySelector('#copy');
  copy.hidden = false;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code);
      document.querySelector('#notice').textContent =
        'Copied. Enter this code in Join after installing.';
    } catch {
      document.querySelector('#notice').textContent = 'Select the game code above to copy it.';
    }
  });
  document.querySelector('#notice').textContent =
    'Keep this code. You can enter it after installing the app.';
}
for (const [id, url] of [
  ['ios', import.meta.env.VITE_IOS_APP_URL],
  ['android', import.meta.env.VITE_ANDROID_APP_URL],
]) {
  if (url && /^https:\/\//.test(url)) {
    const link = document.getElementById(id);
    link.href = url;
    link.hidden = false;
  }
}
if (!import.meta.env.VITE_IOS_APP_URL && !import.meta.env.VITE_ANDROID_APP_URL)
  document.querySelector('#stores').textContent =
    'App downloads will appear here when Tallywise is available in the stores.';
