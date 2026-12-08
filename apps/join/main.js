import './theme.js';
import { updateGameView } from './live-view.js';
import { createClient } from '@supabase/supabase-js';
import { scoreHistory } from '@tallywise/domain/history';
import { installKeyboardVisibility } from './keyboard.js';
import {
  browserRows,
  canBrowserDraftScore,
  canBrowserScore,
  cleanInvitationCode,
  createParticipantApi,
} from './participant.js';

const root = document.querySelector('#app');
installKeyboardVisibility(document, window);
const code = cleanInvitationCode(new URLSearchParams(location.search).get('code'));
const storeLinks = [
  ['ios', import.meta.env.VITE_IOS_APP_URL, 'Download for iPhone'],
  ['android', import.meta.env.VITE_ANDROID_APP_URL, 'Download for Android'],
];

const state = { mode: 'loading', tab: 'score', error: '', game: null, invitation: null };
let api;
let identityId = '';
let pollTimer;
const draftVersions = new WeakMap();
const submitting = new Set();
const startupTimeoutMs = 15_000;

function withStartupTimeout(promise) {
  let timeout;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timeout = setTimeout(
        () => reject(new Error('This is taking too long. Check your connection and try again.')),
        startupTimeoutMs,
      );
    }),
  ]).finally(() => clearTimeout(timeout));
}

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
    const roster = state.invitation.players.filter((player) => player.status !== 'departed');
    if (closed) {
      root.innerHTML = `<section class="card"><p class="eyebrow">${escapeHtml(state.invitation.name)}</p><h1>Joining is closed</h1><p class="muted">This game is closed to new guests.</p><button class="text-button" data-action="back">Back to invitation</button></section>`;
      return;
    }
    root.innerHTML = `<section class="card"><p class="eyebrow">${escapeHtml(state.invitation.name)}</p><h1>Join the game</h1><form id="join-form"><label>Your name<input name="name" maxlength="80" value="${escapeHtml(localStorage.getItem('tallywise.browser-name') || '')}" autocomplete="name"></label><label>Player identity<select name="claimPlayerId"><option value="">Create a new player</option>${roster.map((player) => `<option value="${escapeHtml(player.id)}">${escapeHtml(player.name)}</option>`).join('')}</select></label><label>Join as<select name="role"><option value="player">Player</option>${closed ? '' : '<option value="spectator">Spectator</option>'}</select></label><p class="muted">${closed ? 'This game is closed to new players. Existing players can reclaim their place.' : state.invitation.joinPolicy === 'approval_required' ? 'The host will need to approve your request.' : 'No account needed to join.'}</p><p class="error" role="alert">${escapeHtml(state.error)}</p><button class="button" type="submit">Join as guest</button></form><button class="text-button" data-action="back">Back to invitation</button></section>`;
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
    const history = scoreHistory(game);
    const subjects = game.settings.gameType === 'team' ? game.teams : game.players;
    const sections = history.groups
      .map((group) => {
        const label = group.round
          ? `<h3>Round ${group.round}${group.kind === 'tiebreak' ? ' · Tiebreak' : ''}</h3>`
          : '';
        const names = `<div class="history-row">${subjects.map((subject) => `<strong>${escapeHtml(subject.name)}</strong>`).join('')}</div>`;
        const rows = Array.from(
          { length: group.rowCount },
          (_, index) =>
            `<div class="history-row">${subjects
              .map((subject) => {
                const entry = group.columns[subject.id]?.[index];
                return entry
                  ? `<div><span>${entry.change >= 0 ? '+' : ''}${entry.change}</span><small>=${entry.total}</small></div>`
                  : '<div></div>';
              })
              .join('')}</div>`,
        ).join('');
        return `${label}${names}${rows}`;
      })
      .join('');
    const totalRow = `<div class="history-row">${subjects.map((subject) => `<strong>${history.totals[subject.id] ?? 0}</strong>`).join('')}</div>`;
    const pending = game.scores.filter(
      (score) => score.trackerId === game.settings.primaryTrackerId && score.status === 'pending',
    );
    const pendingRows = pending.length
      ? `<h3>Pending proposals</h3><ul class="history">${pending
          .map((score) => {
            const subject = subjects.find((item) => item.id === score.subjectId);
            return `<li><span>${escapeHtml(subject?.name || 'Player')}</span><strong>${score.value >= 0 ? '+' : ''}${score.value}</strong><small>Awaiting approval</small></li>`;
          })
          .join('')}</ul>`
      : '';
    content = `<section class="card"><h2>Score history</h2>${history.groups.some((group) => group.rowCount) ? `<div class="history-grid" style="--history-columns:${subjects.length}">${sections}<div class="history-row"><strong>Current total</strong></div>${totalRow}</div>` : '<p class="muted">No scores yet.</p>'}${pendingRows}</section>`;
  } else {
    const submitLabel = game.reconciling
      ? 'Waiting for the host'
      : game.paused
        ? 'Scoring is paused'
        : 'Submit score';
    content = (game.settings.gameType === 'team' ? game.teams : game.players)
      .map((subject) => rows.find((row) => row.id === subject.id))
      .map((row) => {
        const canDraft = canBrowserDraftScore(game, identityId, row.id);
        const canSubmit = !game.paused && !game.reconciling;
        const pending = game.scores.some(
          (score) => score.subjectId === row.id && score.status === 'pending',
        );
        return `<section class="card score-row" data-subject="${escapeHtml(row.id)}"><div class="between"><h2>${escapeHtml(row.name)}</h2><strong class="total">${row.total}</strong></div>${pending ? '<p class="pending">Score awaiting host approval</p>' : ''}${canDraft ? `<form class="score-form" data-subject="${escapeHtml(row.id)}"><label>Score change<input name="value" inputmode="numeric" pattern="-?[0-9]+" required placeholder="e.g. 5 or -2"></label><button type="button" data-sign class="sign-control">+ Positive</button><div class="quick-adjustments">${[-10, -5, -1, 1, 5, 10].map((change) => `<button type="button" data-adjust="${change}" class="${change < 0 ? 'negative' : ''}">${change > 0 ? '+' : ''}${change}</button>`).join('')}</div><button type="submit"${canSubmit ? '' : ' disabled'}>${submitLabel}</button></form>` : ''}</section>`;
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
  updateGameView(
    root,
    `<div class="game-heading"><p class="eyebrow">${escapeHtml(game.name)}</p><button class="text-button" data-action="leave">Leave game</button></div><nav class="tabs" aria-label="Game views"><button data-tab="score" class="${state.tab === 'score' ? 'selected' : ''}">Score</button><button data-tab="history" class="${history ? 'selected' : ''}">History</button><button data-tab="podium" class="${podium ? 'selected' : ''}">Leaderboard</button></nav><p class="error" role="alert">${escapeHtml(state.error)}</p>${content}${canRename ? `<section class="card"><form id="rename-form"><label>Change your name<input name="name" maxlength="80" required value="${escapeHtml(game.players.find((item) => item.id === member.playerId)?.name || '')}"></label><button type="submit">Save name</button></form></section>` : ''}<p class="footnote">No account needed to join.</p>`,
  );
  root.querySelectorAll('.score-form input').forEach(updateScoreSign);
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
  const signControl = event.target.closest('[data-sign]');
  if (signControl) {
    const input = signControl.closest('form')?.elements.namedItem('value');
    if (input) {
      input.value = input.value.startsWith('-')
        ? input.value.slice(1)
        : `-${input.value.replace(/^\+/, '')}`;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
  const adjustment = event.target.closest('[data-adjust]');
  if (adjustment) {
    const input = adjustment.closest('form')?.elements.namedItem('value');
    if (input) {
      input.value = String((Number(input.value) || 0) + Number(adjustment.dataset.adjust));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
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
function updateScoreSign(input) {
  const signControl = input.closest('form')?.querySelector('[data-sign]');
  if (!signControl) return;
  const negative = input.value.startsWith('-');
  signControl.classList.toggle('negative', negative);
  signControl.textContent = negative ? '− Negative' : '+ Positive';
}
root.addEventListener('input', (event) => {
  const input = event.target;
  if (input.name !== 'value') return;
  draftVersions.set(input, (draftVersions.get(input) ?? 0) + 1);
  updateScoreSign(input);
});
root.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    if (form.id === 'join-form') {
      const data = new FormData(form);
      const claimPlayerId = String(data.get('claimPlayerId') || '');
      const name =
        String(data.get('name')).trim() ||
        state.invitation.players.find((player) => player.id === claimPlayerId)?.name ||
        '';
      if (!name) throw new Error('Enter a name for the new player.');
      localStorage.setItem('tallywise.browser-name', name);
      const role = data.get('role');
      const result = await api.join(
        code,
        name,
        role,
        role === 'player' ? claimPlayerId || undefined : undefined,
      );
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
      const subjectId = form.dataset.subject;
      if (submitting.has(subjectId) || !canBrowserScore(state.game, identityId, subjectId)) return;
      const input = form.elements.namedItem('value');
      const version = draftVersions.get(input) ?? 0;
      const value = Number(input.value);
      if (!Number.isInteger(value)) throw new Error('Enter a whole number.');
      submitting.add(subjectId);
      try {
        state.game = await api.mutate(state.game, {
          type: 'score',
          subjectId,
          // Older servers use the last known tracker and ignore the new option.
          trackerId: state.game.settings.primaryTrackerId,
          usePrimaryTracker: true,
          value,
        });
        if ((draftVersions.get(input) ?? 0) === version) {
          input.value = '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      } finally {
        submitting.delete(subjectId);
      }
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
  } = await withStartupTimeout(client.auth.getSession());
  if (!session) {
    const result = await withStartupTimeout(client.auth.signInAnonymously());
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
    state.invitation = await withStartupTimeout(api.resolve(code));
    state.mode = 'invitation';
  } catch (error) {
    unavailable(error.message || 'Could not check this invitation. Try again later.');
    return;
  }
  render();
  pollTimer = setInterval(() => void refreshStatus(), 5000);
  void api
    .status(code)
    .then((status) => {
      if (state.mode !== 'invitation') return;
      if (status.status === 'joined') {
        state.game = status.game;
        state.mode = 'game';
      } else if (status.status === 'waiting') state.mode = 'waiting';
      else if (status.status === 'rejected') state.mode = 'rejected';
      render();
    })
    .catch(() => {});
}

void start().catch((error) => {
  unavailable(error.message || 'Could not check this invitation. Try again later.');
});
