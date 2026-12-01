'use strict';

function answerKey(text) {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
}

function enableSuggestions(input, values) {
  const list = document.getElementById(input.getAttribute('aria-controls'));
  const options = [...new Set(values)].sort((a, b) => a.localeCompare(b, 'ru'));
  let active = -1;

  function close() {
    active = -1;
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function show() {
    close();
    const query = answerKey(input.value);
    const matches = options.filter(value => answerKey(value).includes(query));
    list.replaceChildren(...matches.map((value, i) => {
      const row = document.createElement('li');
      row.id = list.id + '-' + i;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', 'false');
      row.textContent = value;
      return row;
    }));
    list.scrollTop = 0;
    list.hidden = matches.length === 0;
    input.setAttribute('aria-expanded', String(!list.hidden));
  }

  function choose(row) {
    input.value = row.textContent;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    close();
  }

  input.addEventListener('focus', show);
  input.addEventListener('click', show);
  input.addEventListener('input', show);
  input.addEventListener('blur', close);
  list.addEventListener('mousedown', event => event.preventDefault());
  list.addEventListener('click', event => {
    const row = event.target.closest('[role="option"]');
    if (row) choose(row);
  });
  input.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && !list.hidden) {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(list.children[active]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) show();
      if (!list.children.length) return;
      if (active >= 0) list.children[active].setAttribute('aria-selected', 'false');
      const last = list.children.length - 1;
      active = event.key === 'ArrowDown' ? Math.min(active + 1, last) : (active < 0 ? last : Math.max(active - 1, 0));
      const row = list.children[active];
      row.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest' });
    }
  });
  return close;
}

function createAnswerForm(records) {
  const form = document.getElementById('answers');
  const title = document.getElementById('answer-title');
  const label = document.getElementById('answer-label');
  const verdict = document.getElementById('verdict');
  const key = document.getElementById('answer-key');
  const correctTitle = document.getElementById('correct-title');
  const correctLabel = document.getElementById('correct-label');
  const stats = document.getElementById('test-stats');
  const submit = form.querySelector('button');
  const closeTitles = enableSuggestions(title, records.map(record => record.slide_title));
  const closeLabels = enableSuggestions(label, records.flatMap(record => record.labels.map(item => item.label)));
  const attempts = new Map();
  let testSize = 0;
  let current;

  function updateStats() {
    const scores = Array.from(attempts.values(), attempt => attempt.firstResult).filter(Boolean);
    document.getElementById('answered-count').textContent = scores.length + ' / ' + testSize;
    for (const field of ['title', 'label']) {
      const correct = scores.filter(score => score[field]).length;
      document.getElementById(field + '-accuracy').textContent = scores.length
        ? Math.round(100 * correct / scores.length) + '% (' + correct + '/' + scores.length + ')' : '—';
    }
  }

  function refresh() {
    const attempt = attempts.get(current);
    title.dataset.result = attempt.result ? (attempt.result.title ? 'correct' : 'incorrect') : '';
    label.dataset.result = attempt.result ? (attempt.result.label ? 'correct' : 'incorrect') : '';
    verdict.textContent = attempt.feedback;
    key.hidden = !attempt.feedback;
    correctTitle.textContent = attempt.feedback ? current.slide_title : '';
    correctLabel.textContent = attempt.feedback ? current.labels[0].label : '';
    submit.disabled = !answerKey(title.value) || !answerKey(label.value);
  }

  form.addEventListener('input', () => {
    Object.assign(attempts.get(current), { title: title.value, label: label.value, feedback: '', result: null });
    refresh();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    closeTitles();
    closeLabels();
    const attempt = attempts.get(current);
    const titleCorrect = answerKey(title.value) === answerKey(current.slide_title);
    const labelCorrect = answerKey(label.value) === answerKey(current.labels[0].label);
    attempt.result = { title: titleCorrect, label: labelCorrect };
    if (!attempt.firstResult) {
      attempt.firstResult = attempt.result;
      updateStats();
    }
    if (titleCorrect && labelCorrect) attempt.feedback = 'Both answers are correct.';
    else if (titleCorrect) attempt.feedback = 'Only the image title is correct.';
    else if (labelCorrect) attempt.feedback = 'Only the label is correct.';
    else attempt.feedback = 'Both answers are incorrect.';
    refresh();
  });

  function show(question) {
    closeTitles();
    closeLabels();
    form.hidden = !question;
    stats.hidden = !question;
    if (!question) return;
    current = question;
    if (!attempts.has(current)) attempts.set(current, { title: '', label: '', feedback: '' });
    const attempt = attempts.get(current);
    title.value = attempt.title;
    label.value = attempt.label;
    refresh();
  }
  function reset(total) {
    attempts.clear();
    testSize = total;
    updateStats();
  }
  return { show, reset };
}
