import { useLayoutEffect, useRef, useState } from 'react';
import { answerKey } from './questions';
import type { TestQuestion } from './questions';

const fields = ['title', 'label'] as const;
type Field = typeof fields[number];
type Result = Record<Field, boolean>;

export interface Attempt {
  title: string;
  label: string;
  result: Result | null;
}

export const emptyAttempt: Attempt = { title: '', label: '', result: null };

function checkAnswers(attempt: Attempt, question: TestQuestion): Attempt {
  const result = {
    title: answerKey(attempt.title) === answerKey(question.slide_title),
    label: answerKey(attempt.label) === answerKey(question.labels[0].label),
  };
  return { ...attempt, result };
}

function verdict(result: Result) {
  if (result.title && result.label) return 'Both answers are correct.';
  if (result.title) return 'Only the image title is correct.';
  if (result.label) return 'Only the label is correct.';
  return 'Both answers are incorrect.';
}

export function TestStats({ attempts, total }: { attempts: Record<number, Attempt>; total: number }) {
  const scores = Object.values(attempts).flatMap(({ result }) => result ? [result] : []);
  function accuracy(field: Field) {
    if (!scores.length) return '—';
    const correct = scores.filter(score => score[field]).length;
    return `${Math.round(100 * correct / scores.length)}% (${correct}/${scores.length})`;
  }
  return <dl id="test-stats" aria-label="Test statistics">
    <div><dt>Answered</dt><dd id="answered-count">{scores.length} / {total}</dd></div>
    <div><dt>Title accuracy</dt><dd id="title-accuracy">{accuracy('title')}</dd></div>
    <div><dt>Label accuracy</dt><dd id="label-accuracy">{accuracy('label')}</dd></div>
  </dl>;
}

interface AnswerListProps {
  field: Field;
  value: string;
  options: string[];
  result: boolean | null;
  onChange: (value: string) => void;
}

function AnswerList({ field, value, options, result, onChange }: AnswerListProps) {
  const [filter, setFilter] = useState('');
  const [overflowing, setOverflowing] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const query = answerKey(filter);
  const matches = query ? options.filter(option => answerKey(option).includes(query)) : options;

  useLayoutEffect(() => {
    const element = viewport.current;
    const content = list.current;
    if (query || !element || !content) return;
    const measure = () => setOverflowing(element.scrollHeight > element.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(content);
    measure();
    return () => observer.disconnect();
  }, [query]);

  const filterLabel = field === 'title' ? 'Filter titles' : 'Filter labels';
  return <fieldset className="answer-field">
    <legend>{field === 'title' ? 'Image title' : 'Label'}</legend>
    {(overflowing || filter) && <input className="answer-filter" type="search" value={filter}
      aria-label={filterLabel} placeholder={`${filterLabel}…`} spellCheck={false} autoComplete="off"
      onChange={event => {
        setFilter(event.target.value);
        if (viewport.current) viewport.current.scrollTop = 0;
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault();
      }} />}
    <div className="answer-scroll" ref={viewport}>
      <ul className="answer-options" ref={list} lang="ru">
        {matches.map(option => <li key={option}>
          <label className="answer-option" data-selected={option === value}
            data-result={option === value && result !== null ? (result ? 'correct' : 'incorrect') : undefined}>
            <input type="radio" name={field} value={option} checked={option === value}
              disabled={result !== null} onChange={() => onChange(option)} />
            <span>{option}</span>
          </label>
        </li>)}
      </ul>
      {!matches.length && <p className="answer-empty" role="status">No matching options.</p>}
    </div>
  </fieldset>;
}

interface AnswerFormProps {
  question: TestQuestion;
  attempt: Attempt;
  onAttemptChange: (update: (attempt: Attempt) => Attempt) => void;
}

export function AnswerForm({ question, attempt, onAttemptChange }: AnswerFormProps) {
  const canCheck = !attempt.result && Boolean(attempt.title && attempt.label);
  return <form id="answers" autoComplete="off" onSubmit={event => {
    event.preventDefault();
    if (!canCheck) return;
    onAttemptChange(current => checkAnswers(current, question));
  }}>
    <div className="answer-lists">
      {fields.map(field => <AnswerList key={field} field={field} value={attempt[field]} options={question.options[field]}
        result={attempt.result?.[field] ?? null}
        onChange={value => onAttemptChange(current => ({ ...current, [field]: value }))} />)}
    </div>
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
