import './theme.js';
import { cleanInvitationCode } from './participant.js';

const form = document.querySelector('.join-form');
const codeInput = form.elements.namedItem('code');

codeInput.addEventListener('input', () => codeInput.setCustomValidity(''));
form.addEventListener('submit', (event) => {
  const code = cleanInvitationCode(codeInput.value);
  if (code) {
    codeInput.value = code;
    return;
  }

  event.preventDefault();
  codeInput.setCustomValidity('Enter the game code from your host.');
  codeInput.reportValidity();
});

const stores = {
  ios: import.meta.env.VITE_IOS_APP_URL,
  android: import.meta.env.VITE_ANDROID_APP_URL,
};

let hasStoreLink = false;
for (const link of document.querySelectorAll('[data-store]')) {
  const url = stores[link.dataset.store];
  if (!url || !/^https:\/\//.test(url)) continue;
  link.href = url;
  link.hidden = false;
  hasStoreLink = true;
}

if (hasStoreLink) {
  document.querySelectorAll('[data-download]').forEach((element) => (element.hidden = false));
  const heroAction = document.querySelector('[data-hero-action]');
  heroAction.href = '#download';
  heroAction.querySelector('[data-action-label]').textContent = 'Get the app';
}
