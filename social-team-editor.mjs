import { escapeHTML as esc, t } from './social-ui.mjs';
import { positions, positionIcon, positionName, teamColor, openPositions } from './social-team-kit.mjs';

const colors = ['#ff596a', '#e93657', '#ff805d', '#ffb08d', '#f7d8bc', '#ef87a0', '#f7f4f3'];
const paths = {
  next: 'M4 12h16m-7-7 7 7-7 7', back: 'M20 12H4m7-7-7 7 7 7',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  logo: 'm12 2 9 4v5c0 6-4 9-9 11-5-2-9-5-9-11V6zm-4 9 3 3 5-5',
  banner: 'M2 5h20v14H2zm0 12 6-6 4 4 3-3 7 7m-6-10h.2',
  lock: 'M5 10h14v11H5zm3 0V7a4 4 0 0 1 8 0v3m-4 4v3',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c-5 5-5 15 0 20 5-5 5-15 0-20Z',
  members: 'M16 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1m11-13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm4-3a4 4 0 0 1 0 7m1 3a5 5 0 0 1 4 5v1',
  check: 'm5 12 5 5 9-10',
};
const icon = key => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
const image = (team, key) => typeof team?.[key] === 'string' &&
  /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(team[key]) ? team[key] : '';

function upload(team, key, title, size) {
  const saved = image(team, key);
  return `<div class="ste-file">
    <label class="ste-upload">${icon(key)}
      <span>${title}<small data-file-title="${key}">${size}</small></span>${icon('upload')}
      <input type="file" name="${key}" aria-label="${title}" accept="image/png,image/jpeg,image/webp">
    </label>
    ${saved ? `<input type="checkbox" hidden name="remove-${key}">` : ''}
    <button type="button" data-clear-file="${key}" ${saved ? '' : 'hidden'}>${t('Retirer', 'Remove')}</button>
    <small data-file-error="${key}" role="alert" hidden></small>
  </div>`;
}

function preview(team) {
  const picture = key => {
    const src = image(team, key);
    return `<img alt="" data-preview-img="${key}" ${src ? `src="${src}"` : 'hidden'}>`;
  };
  const row = (key, label) => `<div class="ste-detail" hidden><strong>${label}</strong><span data-preview="${key}"></span></div>`;
  return `<div class="ste-preview" data-editor-preview>
    <div class="ste-preview-title">${t('Aperçu en direct', 'Live preview')}</div>
    <div class="ste-profile">
      <div class="ste-art">
        <svg viewBox="0 0 480 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="293" cy="96" r="87" fill="none" stroke="currentColor" opacity=".55"/>
          <circle cx="293" cy="96" r="65" fill="currentColor"/>
          <path fill="#181619" opacity=".55" d="M0 141 87 27l28 16 24-11 60 47 29-8 63 48 52-45 44 14 53-32 40 14v90H0Z"/>
          <path fill="#1c191c" d="M0 27 79 92l30 1 60 45 60-27 39 15 76-61 22 9 59-42 55 31v97H0Z"/>
          <path fill="currentColor" opacity=".7" d="m268 126 76-61-32 46 14-21zm98-52 59-42-50 52 5-14zM0 27l79 65-42-21 6 14z"/>
          <path fill="#110f12" d="M0 94 46 68l133 89 43-10 38 5 75-44 35 6 110-46v92H0Z"/>
          <path fill="none" stroke="currentColor" opacity=".6" d="M42 20v16m-8-8h16m243-28v20M418 116v16m-8-8h16"/>
        </svg>
        ${picture('banner')}
        <span class="ste-privacy" data-preview-privacy="private">${icon('lock')}${t('Privée', 'Private')}</span>
        <span class="ste-privacy" data-preview-privacy="public" hidden>${icon('globe')}${t('Publique', 'Public')}</span>
      </div>
      <div class="ste-bio">
        <div class="ste-brand">
          <div class="ste-crest">${icon('logo')}${picture('logo')}</div>
          <span data-preview="tag"></span>
          <small>${icon('members')}${esc(team?.size || 1)}</small>
        </div>
        <h3 data-preview="name"></h3>
        <div class="ste-meta" hidden>${['region', 'language', 'level'].map(key => `<span data-preview="${key}"></span>`).join('')}</div>
        <div class="ste-detail" data-preview-recruiting hidden>
          <strong>${t('Recrutement ouvert', 'Recruiting')}</strong>
          <div class="ste-meta" data-preview-positions>${positions.map(key =>
            `<span data-preview-position="${key}" hidden>${positionIcon(key)}${esc(positionName(key))}</span>`).join('')}</div>
          <span data-preview="wanted"></span>
        </div>
        <p data-preview="description" hidden></p>
        ${row('goals', t('Objectifs', 'Goals'))}
        ${row('availability', t('Disponibilités', 'Availability'))}
        ${row('links', t('Liens', 'Links'))}
      </div>
    </div>
  </div>`;
}

export function editor(team) {
  const profile = team?.settings || {};
  const color = teamColor(profile.color);
  const selected = openPositions(team);
  const steps = [t('Identité', 'Identity'), t('Profil', 'Profile'), t('Recrutement', 'Recruitment')];
  const field = (key, label, max, placeholder, multiline = false) => {
    const attrs = `name="${key}" maxlength="${max}" placeholder="${placeholder}"`;
    const value = esc(profile[key]);
    return `<label>${label}${multiline ? `<textarea ${attrs} rows="2">${value}</textarea>` : `<input ${attrs} value="${value}">`}</label>`;
  };
  return `<form data-team-submit="editor" class="st-editor" novalidate>
    <div class="ste-layout">
      <div class="ste-controls">
        <div class="ste-steps" role="group" aria-label="${t('Étapes', 'Steps')}">
          ${steps.map((step, index) => `<button type="button" data-editor-step="${index}" ${!index ? 'aria-current="step"' : ''}>
            <span>${index + 1}</span>${step}</button>`).join('')}
        </div>
        <div class="ste-panel" role="group" aria-label="${steps[0]}">
          <div class="ste-pair ste-identity">
            <label>${t('Nom de l’équipe', 'Team name')}<input name="name" required minlength="2" maxlength="64"
              placeholder="Nova Five" value="${esc(team?.name)}"></label>
            <label>Tag<input name="tag" pattern="[A-Za-z0-9_\\-]{2,10}" required minlength="2" maxlength="10"
              spellcheck="false" placeholder="NV5" value="${esc(team?.tag)}"></label>
          </div>
          <div class="ste-uploads">
            <div class="ste-pair">
              ${upload(team, 'logo', 'Logo', t('Carré · 1:1', 'Square · 1:1'))}
              ${upload(team, 'banner', t('Bannière', 'Banner'), t('Paysage · 3:1', 'Wide · 3:1'))}
            </div>
            <small>${t('PNG, JPEG ou WebP · 5 Mo maximum par image', 'PNG, JPEG or WebP · Up to 5 MB per image')}</small>
          </div>
          <div class="ste-colors" role="group" aria-label="${t('Couleur de l’équipe', 'Team color')}">
            <strong>${t('Couleur de l’équipe', 'Team color')}</strong>
            <div class="ste-palette">
              ${colors.map(hex => `<button type="button" data-swatch="${hex}" aria-label="${hex}" aria-pressed="${hex === color}"
                style="--swatch:${hex}">${icon('check')}</button>`).join('')}
              <label class="ste-picker">
                <input name="color" type="color" aria-label="${t('Couleur personnalisée', 'Custom color')}" value="${color}">
                <span data-preview="color">${color}</span>
              </label>
            </div>
          </div>
        </div>
        <div class="ste-panel" role="group" aria-label="${steps[1]}" hidden>
          <div class="ste-pair">
            ${field('region', t('Région', 'Region'), 50, 'EU West')}
            ${field('language', t('Langue principale', 'Main language'), 50, t('Français', 'English'))}
            ${field('level', t('Niveau de l’équipe', 'Team level'), 50, t('Diamant', 'Diamond'))}
            ${field('availability', t('Disponibilités', 'Availability'), 160, t('Mar. et jeu. à 20 h CET', 'Tue & Thu at 8 PM CET'))}
          </div>
          ${field('description', 'Description', 1000, t('Ton équipe, son histoire, son style de jeu…', 'Your team, its story and playstyle…'), true)}
          ${field('goals', t('Objectifs compétitifs', 'Competitive goals'), 600, t('Tournois, divisions, objectifs de saison…', 'Tournaments, divisions, season goals…'), true)}
          ${field('discord', t('Invitation Discord', 'Discord invite'), 150, 'https://discord.gg/…')}
          ${field('socials', t('Réseaux sociaux · un lien HTTPS par ligne', 'Social links · one HTTPS URL per line'), 800, 'https://…', true)}
        </div>
        <div class="ste-panel" role="group" aria-label="${steps[2]}" hidden>
          <label class="ste-toggle">
            <input name="public" type="checkbox" ${team?.public ? 'checked' : ''}>
            <span>${t('Équipe publique', 'Public team')}<small>${t('Les joueurs connectés verront le profil et les liens de l’équipe dans l’annuaire.',
              'Signed-in players will see the team profile and links in the directory.')}</small></span>
          </label>
          <label class="ste-toggle">
            <input name="recruiting" type="checkbox" ${team?.public ? (team.recruiting ? 'checked' : '') : 'disabled'}>
            <span>${t('Accepter les candidatures', 'Accept applications')}
              <small data-private-hint>${t('Rends l’équipe publique pour recevoir des candidatures.', 'Make your team public to receive applications.')}</small>
            </span>
          </label>
          ${team?.recruiting ? `<small data-close-warning role="alert" hidden>${t('Enregistrer ce changement supprimera les candidatures en attente.',
            'Saving this change will delete all pending applications.')}</small>` : ''}
          <div class="ste-positions" role="group" aria-label="${t('Postes recherchés', 'Open positions')}">
            <strong>${t('Postes recherchés', 'Open positions')}</strong>
            <input type="hidden" name="positions" value="${selected.join(',')}">
            <div>${positions.map(key => `<button type="button" data-position="${key}" aria-pressed="${selected.includes(key)}">
              ${positionIcon(key)}${esc(positionName(key))}</button>`).join('')}</div>
          </div>
          ${field('wanted', t('Profils recherchés', 'Who we’re looking for'), 500, t('Expérience, niveau, disponibilités…', 'Experience, level, availability…'), true)}
        </div>
        <div class="ste-actions">
          <button type="button" data-editor-back hidden>${icon('back')}${t('Retour', 'Back')}</button>
          <button type="button" class="so-btn primary" data-editor-next>${t('Suivant', 'Next')}${icon('next')}</button>
          <button type="submit" class="so-btn primary" hidden>${team ? t('Enregistrer', 'Save changes') : t('Créer mon équipe', 'Create my team')}</button>
        </div>
      </div>
      ${preview(team)}
    </div>
  </form>`;
}

function bindUpload(form, key, signal) {
  const input = form.elements.namedItem(key);
  const remove = form.elements.namedItem('remove-' + key);
  const clear = form.querySelector('[data-clear-file=' + key + ']');
  const title = form.querySelector('[data-file-title=' + key + ']');
  const error = form.querySelector('[data-file-error=' + key + ']');
  const preview = form.querySelector('[data-preview-img=' + key + ']');
  const original = preview.getAttribute('src');
  const size = title.textContent;
  let url;
  function release() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
  }
  function refresh(invalid = false) {
    release();
    const file = input.files[0];
    if (file) {
      if (remove) remove.checked = false;
      invalid ||= !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || !file.size || file.size > 5 * 1024 * 1024;
      if (!invalid) url = URL.createObjectURL(file);
    }
    const src = url || (!remove?.checked && original);
    preview.hidden = !src;
    if (src) preview.src = src;
    else preview.removeAttribute('src');
    title.textContent = file?.name || size;
    clear.hidden = !file && !original;
    clear.textContent = remove?.checked ? t('Restaurer', 'Restore') : t('Retirer', 'Remove');
    error.hidden = !invalid;
    error.textContent = invalid ? t('Image invalide. Choisis un PNG, JPEG ou WebP de 5 Mo maximum.',
      'Invalid image. Choose a PNG, JPEG or WebP up to 5 MB.') : '';
    input.setCustomValidity(error.textContent);
  }
  input.addEventListener('change', () => refresh(), { signal });
  preview.addEventListener('error', () => { if (url) refresh(true); }, { signal });
  clear.addEventListener('click', () => {
    if (input.files.length) input.value = '';
    else if (remove) remove.checked = !remove.checked;
    refresh();
    if (clear.hidden) input.focus();
  }, { signal });
  signal.addEventListener('abort', release, { once: true });
}

function syncProfile(form) {
  const get = key => form.elements.namedItem(key);
  const value = key => get(key).value.trim();
  const find = selector => form.querySelector(selector);
  const show = (key, text) => {
    const node = find('[data-preview=' + key + ']');
    if (node.textContent !== text) node.textContent = text;
    node.hidden = !text;
    if (node.parentElement.matches('.ste-detail:not([data-preview-recruiting])')) node.parentElement.hidden = !text;
  };
  const isPublic = get('public').checked;
  get('recruiting').disabled = !isPublic;
  if (!isPublic) get('recruiting').checked = false;
  const recruiting = get('recruiting').checked;
  find('[data-private-hint]').hidden = isPublic;
  const warning = find('[data-close-warning]');
  if (warning) warning.hidden = recruiting;
  find('[data-preview-privacy=private]').hidden = isPublic;
  find('[data-preview-privacy=public]').hidden = !isPublic;

  const color = teamColor(value('color'));
  form.style.setProperty('--ste-color', color);
  show('color', color);
  for (const button of form.querySelectorAll('[data-swatch]')) {
    button.setAttribute('aria-pressed', String(button.dataset.swatch === color));
  }
  show('name', value('name') || t('Ton équipe', 'Your team'));
  show('tag', value('tag').toUpperCase() || 'TAG');
  for (const key of ['region', 'language', 'level', 'description', 'goals', 'availability', 'wanted']) show(key, value(key));
  find('.ste-meta').hidden = !['region', 'language', 'level'].some(key => value(key));
  show('links', [value('discord'), value('socials')].filter(Boolean).join('\n'));
  const selected = positions.filter(key => find('[data-position=' + key + ']').getAttribute('aria-pressed') === 'true');
  get('positions').value = selected.join(',');
  find('[data-preview-recruiting]').hidden = !recruiting;
  find('[data-preview-positions]').hidden = !selected.length;
  for (const key of positions) find('[data-preview-position=' + key + ']').hidden = !selected.includes(key);
}

function validateFields(form) {
  const get = key => form.elements.namedItem(key);
  const value = key => get(key).value.trim();
  const name = value('name');
  get('name').setCustomValidity([...name].length >= 2 && !/[\x00-\x1f\x7f]/.test(name) ? '' :
    t('Indique un nom de 2 à 64 caractères.', 'Enter a name with 2 to 64 characters.'));
  get('tag').setCustomValidity(/^[a-zA-Z0-9_-]{2,10}$/.test(get('tag').value) ? '' :
    t('Utilise 2 à 10 lettres, chiffres, tirets ou tirets bas.', 'Use 2 to 10 letters, numbers, hyphens or underscores.'));
  for (const key of ['region', 'language', 'level', 'availability']) {
    get(key).setCustomValidity(/[\x00-\x1f\x7f]/.test(get(key).value) ?
      t('Supprime les caractères de contrôle.', 'Remove control characters.') : '');
  }
  const discord = value('discord');
  get('discord').setCustomValidity(!discord || /^https:\/\/(?:discord\.gg\/|discord\.com\/invite\/)[a-zA-Z0-9_-]+$/.test(discord) ? '' :
    t('Utilise une invitation Discord en HTTPS.', 'Use an HTTPS Discord invite.'));
  const links = value('socials');
  const valid = links.split('\n').every(line => /^https:\/\/[a-zA-Z0-9.-]+(\/[a-zA-Z0-9_?&=/%.#~-]*)?$/.test(line.trim()));
  get('socials').setCustomValidity(!links || valid ? '' :
    t('Indique un lien HTTPS valide par ligne.', 'Enter one valid HTTPS link per line.'));
}

// Each display owns its listeners and the temporary URLs for unsaved images.
export function bindEditor(root, parentSignal) {
  const form = root.querySelector('[data-team-submit="editor"]');
  if (!form || parentSignal?.aborted) return;
  const controller = new AbortController();
  const { signal } = controller;
  const cleanup = () => controller.abort();
  parentSignal?.addEventListener('abort', cleanup, { signal, once: true });
  for (const key of ['logo', 'banner']) bindUpload(form, key, signal);
  const panels = [...form.querySelectorAll('.ste-panel')];
  const steps = [...form.querySelectorAll('[data-editor-step]')];
  const back = form.querySelector('[data-editor-back]');
  const next = form.querySelector('[data-editor-next]');
  const submit = form.querySelector('[type=submit]');
  let current = 0;
  function display(index) {
    current = index;
    panels.forEach((panel, i) => {
      panel.hidden = i !== index;
      if (i === index) steps[i].setAttribute('aria-current', 'step');
      else steps[i].removeAttribute('aria-current');
      steps[i].classList.toggle('ste-done', i < index);
    });
    back.hidden = !index;
    next.hidden = index === panels.length - 1;
    submit.hidden = !next.hidden;
    steps[index].focus();
    steps[index].scrollIntoView({ block: 'nearest' });
  }
  function validBefore(index) {
    validateFields(form);
    for (let i = 0; i < index; i++) {
      const invalid = panels[i].querySelector(':invalid');
      if (invalid) {
        if (current !== i) display(i);
        invalid.reportValidity();
        return false;
      }
    }
    return true;
  }
  function go(index) {
    if (index < current || (index > current && validBefore(index))) display(index);
  }
  steps.forEach((step, index) => step.addEventListener('click', () => go(index), { signal }));
  back.addEventListener('click', () => go(current - 1), { signal });
  next.addEventListener('click', () => go(current + 1), { signal });
  form.addEventListener('click', event => {
    const button = event.target.closest('[data-swatch],[data-position]');
    if (!button) return;
    if (button.dataset.swatch) form.elements.namedItem('color').value = button.dataset.swatch;
    else button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
    syncProfile(form);
  }, { signal });
  form.addEventListener('input', event => {
    if (event.target.type !== 'file') event.target.setCustomValidity('');
    syncProfile(form);
  }, { signal });
  form.addEventListener('submit', event => {
    // Implicit submission with Enter only advances one step. The parent saves the last step.
    syncProfile(form);
    const finalStep = current === panels.length - 1;
    if (finalStep && validBefore(panels.length)) {
      for (const key of ['name', 'socials', 'discord']) {
        const field = form.elements.namedItem(key);
        field.value = field.value.trim();
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (!finalStep) go(current + 1);
  }, { signal });
  syncProfile(form);
  return cleanup;
}
