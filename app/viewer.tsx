import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { AnswerForm, TestStats, createChoices, emptyAttempt } from './answers';
import type { Attempt } from './answers';
import { Figure } from './figure';
import { createTestDeck, readQuestions, shuffle } from './questions';
import type { Question, TestQuestion } from './questions';

type Mode = 'viewer' | 'test';
type Session = { mode: 'viewer'; index: number } | { mode: 'test'; index: number; deck: TestQuestion[] };

interface Decks {
  viewer: Question[];
  test: TestQuestion[];
  choices: ReturnType<typeof createChoices>;
}

function Workspace({ question, quiz }: { question: Question; quiz: ReactNode }) {
  const [selected, setSelected] = useState<number | null>(null);
  return <div className="workspace">
    <Figure question={question} selected={selected} testing={Boolean(quiz)} />
    <aside aria-labelledby="labels-title">
      <div className="legend-heading">
        <h2 id="labels-title">{quiz ? 'Your answers' : 'Labels'}</h2>
        {!quiz && <span id="label-count">{question.labels.length}</span>}
      </div>
      {quiz ?? <ol id="labels" lang="ru">
        {question.labels.map(({ label }, i) => <li key={i}>
          <button type="button" className="label" value={i} aria-pressed={selected === i}
            onClick={() => setSelected(current => current === i ? null : i)}>
            <span className="badge">{i + 1}</span>{label}
          </button>
        </li>)}
      </ol>}
    </aside>
  </div>;
}

function App() {
  const [decks, setDecks] = useState<Decks | null>(null);
  const [status, setStatus] = useState('Loading questions…');
  const [session, setSession] = useState<Session | null>(null);
  const [attempts, setAttempts] = useState<Record<number, Attempt>>({});
  const viewerPosition = useRef(0);
  const returnFocus = useRef<Mode>(null);
  const viewerButton = useRef<HTMLButtonElement>(null);
  const testButton = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLSelectElement>(null);
  const caption = useRef<HTMLHeadingElement>(null);
  const mode = session?.mode;
  const index = session?.index ?? 0;
  const questions = session?.mode === 'test' ? session.deck : decks?.viewer;
  const question = questions?.[index];
  const testQuestion = session?.mode === 'test' ? session.deck[index] : null;
  const count = questions?.length ?? 0;

  useEffect(() => {
    const request = new AbortController();
    readQuestions(request.signal).then(questions => {
      if (request.signal.aborted) return;
      if (!questions.length) {
        setStatus('No questions in slides.json.');
        return;
      }
      setDecks({ viewer: questions, test: createTestDeck(questions), choices: createChoices(questions) });
    }).catch((error: unknown) => {
      if (!request.signal.aborted) {
        const detail = error instanceof Error ? error.message : String(error);
        setStatus(`Unable to open the question data. ${detail}`);
      }
    });
    return () => request.abort();
  }, []);

  useLayoutEffect(() => {
    if (mode) caption.current?.focus();
    else if (returnFocus.current) {
      const button = returnFocus.current === 'viewer' ? viewerButton : testButton;
      button.current?.focus();
      returnFocus.current = null;
    }
  }, [mode]);

  const showQuestion = useCallback((nextIndex: number) => {
    if (nextIndex >= 0 && nextIndex < count) {
      setSession(current => current && { ...current, index: nextIndex });
    }
  }, [count]);

  useEffect(() => {
    if (!mode) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.target === picker.current || event.target instanceof HTMLInputElement ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        showQuestion(index + (event.key === 'ArrowRight' ? 1 : -1));
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mode, index, showQuestion]);

  function startTest() {
    if (!decks) return;
    setAttempts({});
    setSession({ mode: 'test', index: 0, deck: shuffle(decks.test) });
  }

  function openStartScreen() {
    if (!mode) return;
    if (mode === 'viewer') viewerPosition.current = index;
    returnFocus.current = mode;
    setSession(null);
  }

  function updateAttempt(update: (attempt: Attempt) => Attempt) {
    setAttempts(current => ({ ...current, [index]: update(current[index] ?? emptyAttempt) }));
  }

  return <>
    <header className="masthead">
      <div className="brand"><span className="brand-mark" aria-hidden="true" />Vano test</div>
      {mode && questions && <div className="picker" id="study-controls">
        <button id="home" type="button" onClick={openStartScreen}>← Start screen</button>
        <label htmlFor="questions">Question index</label>
        <select id="questions" ref={picker} aria-label="Select a question" value={index}
          onChange={event => showQuestion(Number(event.target.value))}>
          {questions.map((item, i) => <option key={i} value={i}>
            {mode === 'test' ? `Question ${i + 1}` : `${i + 1}. ${item.slide_title}`}
          </option>)}
        </select>
      </div>}
    </header>
    <main>
      {!decks && <p id="status" role="status">{status}</p>}
      {decks && !mode && <section id="start-screen" aria-labelledby="start-heading">
        <h1 id="start-heading">Choose a study mode</h1>
        <div className="mode-choices">
          <button id="viewer-mode" ref={viewerButton} type="button"
            onClick={() => setSession({ mode: 'viewer', index: viewerPosition.current })}>
            <strong>Open viewer</strong><span>Explore the slides with their labels and arrows.</span>
          </button>
          <button id="test-mode" ref={testButton} type="button" disabled={!decks.test.length} onClick={startTest}>
            <strong>Start test</strong><span>Identify each specimen and the structure indicated by its arrows.</span>
          </button>
        </div>
      </section>}
      {mode && question && decks && <article id="viewer">
        <header className="question-header">
          <p className="eyebrow" id="slide-number">{testQuestion ? 'Test' : `Slide ${question.slide_num}`}</p>
          <h1 id="caption" ref={caption} lang={testQuestion ? 'en' : 'ru'} tabIndex={-1}>
            {testQuestion ? 'Identify the specimen and labeled structure' : question.slide_title}
          </h1>
          {testQuestion && <TestStats attempts={attempts} total={count} />}
        </header>
        <Workspace key={index} question={question} quiz={testQuestion ? <AnswerForm question={testQuestion} choices={decks.choices}
          attempt={attempts[index] ?? emptyAttempt} onAttemptChange={updateAttempt} /> : null} />
        <nav className="navigation" aria-label="Question navigation">
          <span id="position" aria-live="polite">Question {index + 1} of {count}</span>
          <div>
            <button id="prev" type="button" disabled={index === 0} onClick={() => showQuestion(index - 1)}>
              <span aria-hidden="true">←</span> Previous
            </button>
            <button id="next" type="button" disabled={index === count - 1} onClick={() => showQuestion(index + 1)}>
              Next <span aria-hidden="true">→</span>
            </button>
          </div>
        </nav>
      </article>}
    </main>
  </>;
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing React root.');
createRoot(root).render(<App />);
