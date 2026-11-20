import { createClient } from '@supabase/supabase-js';
import {
  browserHistory,
  browserRows,
  canBrowserScore,
  cleanInvitationCode,
  createParticipantApi,
} from './participant.js';

const root = document.querySelector('#app');
const code = cleanInvitationCode(new URLSearchParams(location.search).get('code'));
const storeLinks = [
  ['ios', import.meta.env.VITE_IOS_APP_URL, 'Download for iPhone'],
  ['android', import.meta.env.VITE_ANDROID_APP_URL, 'Download for Android'],
];

const state = { mode: 'loading', tab: 'score', error: '', game: null, invitation: null };
let api;
let identityId = '';
let pollTimer;

function escapeHtml(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char],
  );
}

function unavailable(message = 'This invitation is no longer available.') {
  state.mode = 'unavailable';
  root.innerHTML = `<section class="card"><p class="eyebrow">Invitation unavailable</p><h1>Can’t join this game</h1><p class="muted">${escapeHtml(message)}</p></section>`;
}

function render() {
  if (state.mode === 'unavailable') return unavailable(state.error || undefined);
  if (state.mode === 'loading') {
    root.innerHTML = '<section class="card"><p class="muted">Checking invitation…</p></section>';
    return;
  }
  if (state.mode === 'invitation') {
    root.innerHTML = `<section class="card"><p class="eyebrow">You’re invited to</p><h1>${escapeHtml(state.invitation.name)}</h1><p class="code">${escapeHtml(code)}</p><a class="button" href="tallywise://join?code=${encodeURIComponent(code)}">Open in Tallywise</a><button data-action="browser">Use web browser</button><p class="footnote">No account needed to join.</p><div class="stores">${storeLinks.map(([id]) => `<a id="${id}" hidden></a>`).join('')}</div></section>`;
    storeLinks.forEach(([id, url, label]) => {
      const link = root.querySelector(`#${id}`);
      if (url && /^https:\/\//.test(url)) {
        link.href = url;
        link.textContent = label;
        link.hidden = false;
      }
    });
    return;
  }
  if (state.mode === 'join') {
    const closed = state.invitation.joinPolicy === 'closed';
    root.innerHTML = `<section class="card"><p class="eyebrow">${escapeHtml(state.invitation.name)}</p><h1>Join the game</h1><form id="join-form"><label>Your name<input name="name" maxlength="80" required value="${escapeHtml(localStorage.getItem('tallywise.browser-name') || '')}" autocomplete="name"></label><label>Join as<select name="role"><option value="player">Player</option>${closed ? '' : '<option value="spectator">Spectator</option>'}</select></label><p class="muted">${closed ? 'This game is closed to new players. Existing players can reclaim their place by using the same name.' : state.invitation.joinPolicy === 'approval_required' ? 'The host will need to approve your request.' : 'No account needed to join.'}</p><p class="error" role="alert">${escapeHtml(state.error)}</p><button class="button" type="submit">Join as guest</button></form><button class="text-button" data-action="back">Back to invitation</button></section>`;
    return;
  }
  if (state.mode === 'waiting' || state.mode === 'rejected') {
    const rejected = state.mode === 'rejected';
    root.innerHTML = `<section class="card"><p class="eyebrow">${escapeHtml(state.invitation.name)}</p><h1>${rejected ? 'Request declined' : 'Waiting for the host'}</h1><p class="muted">${rejected ? 'You can send another join request.' : 'You’ll enter the game as soon as the host approves your request.'}</p>${rejected ? '<button class="button" data-action="retry">Try again</button>' : ''}<button class="text-button" data-action="back">Back to invitation</button></section>`;
    return;
  }
  renderGame();
}

function renderGame() {
  const game = state.game;
  if (!game) return;
  const member = game.members.find((item) => item.identityId === identityId);
  const rows = browserRows(game);
  const podium = state.tab === 'podium';
  const history = state.tab === 'history';
  let content;
  if (podium) {
    content = `<section class="card"><h2>Leaderboard</h2><ol class="leaderboard">${rows.map((row, index) => `<li><span>${index + 1}. ${escapeHtml(row.name)}</span><strong>${row.total}</strong></li>`).join('')}</ol></section>`;
  } else if (history) {
    const entries = browserHistory(game);
    content = `<section class="card"><h2>Score history</h2>${entries.length ? `<ol class="history">${entries.map((score) => `<li><span>${escapeHtml(game.players.find((item) => item.id === score.subjectId)?.name || game.teams.find((item) => item.id === score.subjectId)?.name || 'Player')}</span><strong>${score.value >= 0 ? '+' : ''}${score.value} → ${score.total}</strong><small>${score.round ? `Round ${score.round} · ` : ''}${score.status === 'pending' ? 'Awaiting approval' : new Date(score.at).toLocaleString()}</small></li>`).join('')}</ol>` : '<p class="muted">No scores yet.</p>'}</section>`;
  } else {
    content = rows
      .map((row) => {
        const canScore = canBrowserScore(game, identityId, row.id);
        const pending = game.scores.some(
          (score) => score.subjectId === row.id && score.status === 'pending',
        );
        return `<section class="card score-row"><div class="between"><h2>${escapeHtml(row.name)}</h2><strong class="total">${row.total}</strong></div>${pending ? '<p class="pending">Score awaiting host approval</p>' : ''}${canScore ? `<form class="score-form" data-subject="${escapeHtml(row.id)}"><label>Score change<input name="value" inputmode="numeric" pattern="-?[0-9]+" required placeholder="e.g. 5 or -2"></label><button type="submit">Submit score</button></form>` : ''}</section>`;
      })
      .join('');
    const pending = game.scores.filter((score) => score.status === 'pending');
    if (identityId === game.hostId && pending.length) {
      content += `<section class="card"><h2>Scores to review</h2>${pending
        .map((score) => {
          const name =
            game.players.find((item) => item.id === score.subjectId)?.name ||
            game.teams.find((item) => item.id === score.subjectId)?.name ||
            'Player';
          return `<div class="review-row"><span>${escapeHtml(name)}: ${score.value >= 0 ? '+' : ''}${score.value}</span><div><button data-review="${escapeHtml(score.id)}" data-approve="true">Approve</button><button class="reject" data-review="${escapeHtml(score.id)}" data-approve="false">Reject</button></div></div>`;
        })
        .join('')}</section>`;
    }
  }
  const canRename = Boolean(
    member?.playerId && game.settings.allowSelfNaming && game.lifecycle === 'active',
  );
  root.innerHTML = `<div class="game-heading"><p class="eyebrow">${escapeHtml(game.name)}</p><button class="text-button" data-action="leave">Leave game</button></div><nav class="tabs" aria-label="Game views"><button data-tab="score" class="${state.tab === 'score' ? 'selected' : ''}">Score</button><button data-tab="history" class="${history ? 'selected' : ''}">History</button><button data-tab="podium" class="${podium ? 'selected' : ''}">Leaderboard</button></nav><p class="error" role="alert">${escapeHtml(state.error)}</p>${content}${canRename ? `<section class="card"><form id="rename-form"><label>Change your name<input name="name" maxlength="80" required value="${escapeHtml(game.players.find((item) => item.id === member.playerId)?.name || '')}"></label><button type="submit">Save name</button></form></section>` : ''}<p class="footnote">No account needed to join.</p>`;
}

async function refreshStatus() {
  if (!api || !['waiting', 'rejected', 'game'].includes(state.mode)) return;
  try {
    const result = await api.status(code);
    if (result.status === 'joined') {
      state.mode = 'game';
      state.game = result.game;
    } else if (result.status === 'rejected') state.mode = 'rejected';
    else if (result.status === 'waiting') state.mode = 'waiting';
    render();
  } catch (error) {
    if (error.code === 'invalid_invitation') unavailable(error.message);
  }
}

root.addEventListener('click', async (event) => {
  const reviewButton = event.target.closest('[data-review]');
  if (reviewButton && identityId === state.game?.hostId) {
    try {
      state.game = await api.mutate(state.game, {
        type: 'review',
        scoreId: reviewButton.dataset.review,
        approve: reviewButton.dataset.approve === 'true',
      });
      state.error = '';
    } catch (error) {
      state.error = error.message;
    }
    render();
    return;
  }
  const tab = event.target.closest('[data-tab]')?.dataset.tab;
  if (tab) {
    state.tab = tab;
    state.error = '';
    render();
    return;
  }
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (action === 'browser') {
    state.mode = 'join';
    state.error = '';
    render();
  }
  if (action === 'back') {
    state.mode = 'invitation';
    state.error = '';
    render();
  }
  if (action === 'retry') {
    state.mode = 'join';
    state.error = '';
    render();
  }
  if (action === 'leave') {
    state.mode = 'invitation';
    state.game = null;
    state.tab = 'score';
    render();
  }
});
root.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    if (form.id === 'join-form') {
      const data = new FormData(form);
      const name = String(data.get('name')).trim();
      localStorage.setItem('tallywise.browser-name', name);
      const result = await api.join(code, name, data.get('role'));
      if (result.game) {
        state.game = result.game;
        state.mode = 'game';
      } else state.mode = 'waiting';
      state.error = '';
      render();
      return;
    }
    if (form.id === 'rename-form') {
      const member = state.game.members.find((item) => item.identityId === identityId);
      const game = await api.mutate(state.game, {
        type: 'player',
        playerId: member.playerId,
        name: String(new FormData(form).get('name')).trim(),
      });
      state.game = game;
      state.error = '';
      render();
      return;
    }
    if (form.matches('.score-form')) {
      const value = Number(new FormData(form).get('value'));
      if (!Number.isInteger(value)) throw new Error('Enter a whole number.');
      state.game = await api.mutate(state.game, {
        type: 'score',
        subjectId: form.dataset.subject,
        trackerId: state.game.settings.primaryTrackerId,
        value,
      });
      state.error = '';
      render();
    }
  } catch (error) {
    state.error = error.message || 'The action could not be completed.';
    render();
  }
});

async function start() {
  if (!code) {
    unavailable();
    return;
  }
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    unavailable('Browser joining is not configured yet.');
    return;
  }
  const client = createClient(url, anonKey);
  let {
    data: { session },
  } = await client.auth.getSession();
  if (!session) {
    const result = await client.auth.signInAnonymously();
    if (result.error) {
      unavailable('Could not start a guest session. Try again later.');
      return;
    }
    session = result.data.session;
  }
  identityId = session.user.id;
  const deviceId = localStorage.getItem('tallywise.browser-device') || crypto.randomUUID();
  localStorage.setItem('tallywise.browser-device', deviceId);
  api = createParticipantApi(client, deviceId);
  try {
    state.invitation = await api.resolve(code);
    state.mode = 'invitation';
  } catch (error) {
    unavailable(error.message);
    return;
  }
  const status = await api.status(code).catch(() => null);
  if (status?.status === 'joined') {
    state.game = status.game;
    state.mode = 'game';
  } else if (status?.status === 'waiting') state.mode = 'waiting';
  else if (status?.status === 'rejected') state.mode = 'rejected';
  render();
  pollTimer = setInterval(() => void refreshStatus(), 5000);
}

void start();
