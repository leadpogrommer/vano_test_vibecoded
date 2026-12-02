import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Question, TestQuestion } from './questions';

const fields = ['title', 'label'] as const;
type Field = typeof fields[number];
type Choices = Record<Field, string[]>;
type Result = Record<Field, boolean>;

export interface Attempt {
  title: string;
  label: string;
  result: Result | null;
  firstResult: Result | null;
}

export const emptyAttempt: Attempt = { title: '', label: '', result: null, firstResult: null };

function answerKey(text: string) {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
}

export function createChoices(questions: Question[]): Choices {
  const sortUnique = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'ru'));
  return {
    title: sortUnique(questions.map(question => question.slide_title)),
    label: sortUnique(questions.flatMap(question => question.labels.map(item => item.label))),
  };
}

export function checkAnswers(attempt: Attempt, question: TestQuestion): Attempt {
  const result = {
    title: answerKey(attempt.title) === answerKey(question.slide_title),
    label: answerKey(attempt.label) === answerKey(question.labels[0].label),
  };
  return { ...attempt, result, firstResult: attempt.firstResult ?? result };
}

function verdict(result: Result) {
  if (result.title && result.label) return 'Both answers are correct.';
  if (result.title) return 'Only the image title is correct.';
  if (result.label) return 'Only the label is correct.';
  return 'Both answers are incorrect.';
}

export function TestStats({ attempts, total }: { attempts: Record<number, Attempt>; total: number }) {
  const scores = Object.values(attempts).flatMap(({ firstResult }) => firstResult ? [firstResult] : []);
  function accuracy(field: Field) {
    if (!scores.length) return '—';
    const correct = scores.filter(score => score[field]).length;
    return `${Math.round(100 * correct / scores.length)}% (${correct}/${scores.length})`;
  }
  return <dl id="test-stats" aria-label="Test statistics">
    <div><dt>Answered</dt><dd id="answered-count">{scores.length} / {total}</dd></div>
    <div><dt>Title accuracy · first check</dt><dd id="title-accuracy">{accuracy('title')}</dd></div>
    <div><dt>Label accuracy · first check</dt><dd id="label-accuracy">{accuracy('label')}</dd></div>
  </dl>;
}

interface AnswerInputProps {
  field: Field;
  value: string;
  options: string[];
  result: Result | null;
  active: number | null;
  onActiveChange: (active: number | null) => void;
  onChange: (value: string) => void;
}

function AnswerInput({ field, value, options, result, active, onActiveChange, onChange }: AnswerInputProps) {
  const list = useRef<HTMLUListElement>(null);
  const id = `answer-${field}`;
  const listId = `${field}-options`;
  const query = answerKey(value);
  const matches = options.filter(option => answerKey(option).includes(query));
  const expanded = active !== null && matches.length > 0;
  const selected = expanded && active >= 0 ? `${listId}-${active}` : undefined;

  useLayoutEffect(() => {
    if (active === null || !list.current) return;
    if (active < 0) list.current.scrollTop = 0;
    else list.current.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, value]);

  function choose(option: string) {
    onChange(option);
    onActiveChange(null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      onActiveChange(null);
    } else if (event.key === 'Enter' && active !== null && active >= 0 && matches[active] !== undefined) {
      event.preventDefault();
      choose(matches[active]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!matches.length) return;
      const current = active ?? -1;
      const last = matches.length - 1;
      const next = event.key === 'ArrowDown' ? Math.min(current + 1, last) : (current < 0 ? last : Math.max(current - 1, 0));
      onActiveChange(next);
    }
  }

  return <div className="answer-field">
    <label htmlFor={id}>{field === 'title' ? 'Image title' : 'Label'}</label>
    <input id={id} lang="ru" role="combobox" aria-autocomplete="list" aria-expanded={expanded}
      aria-controls={listId} aria-activedescendant={selected} required spellCheck={false} value={value}
      data-result={result ? (result[field] ? 'correct' : 'incorrect') : undefined}
      onFocus={() => onActiveChange(-1)} onClick={() => onActiveChange(-1)} onBlur={() => onActiveChange(null)}
      onChange={event => { onChange(event.target.value); onActiveChange(-1); }} onKeyDown={onKeyDown} />
    <ul id={listId} ref={list} className="suggestions" role="listbox" aria-label={field === 'title' ? 'Image titles' : 'Labels'}
      lang="ru" hidden={!expanded} onMouseDown={event => event.preventDefault()}>
      {expanded && matches.map((option, i) => <li key={option} id={`${listId}-${i}`} role="option"
        aria-selected={active === i} onClick={() => choose(option)}>{option}</li>)}
    </ul>
  </div>;
}

interface AnswerFormProps {
  question: TestQuestion;
  choices: Choices;
  attempt: Attempt;
  onAttemptChange: (update: (attempt: Attempt) => Attempt) => void;
}

export function AnswerForm({ question, choices, attempt, onAttemptChange }: AnswerFormProps) {
  const [menu, setMenu] = useState<{ field: Field; active: number } | null>(null);
  const canCheck = Boolean(answerKey(attempt.title) && answerKey(attempt.label));
  return <form id="answers" autoComplete="off" onSubmit={event => {
    event.preventDefault();
    if (!canCheck) return;
    setMenu(null);
    onAttemptChange(current => checkAnswers(current, question));
  }}>
    {fields.map(field => <AnswerInput key={field} field={field} value={attempt[field]} options={choices[field]}
      result={attempt.result} active={menu?.field === field ? menu.active : null}
      onActiveChange={active => setMenu(current => active === null ? (current?.field === field ? null : current) : { field, active })}
      onChange={value => onAttemptChange(current => ({ ...current, [field]: value, result: null }))} />)}
    <button type="submit" disabled={!canCheck}>Check answers</button>
    <div id="feedback" role="status">
      <p id="verdict">{attempt.result && verdict(attempt.result)}</p>
      {attempt.result && <dl id="answer-key">
        <dt>Correct image title</dt><dd id="correct-title" lang="ru">{question.slide_title}</dd>
        <dt>Correct label</dt><dd id="correct-label" lang="ru">{question.labels[0].label}</dd>
      </dl>}
    </div>
  </form>;
}
