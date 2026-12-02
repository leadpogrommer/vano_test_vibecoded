export type Point = [x: number, y: number];

export interface SlideLabel {
  label: string;
  points: Point[];
}

interface Slide {
  slide_num: number;
  slide_title: string;
  image_path: string;
  labels: SlideLabel[];
}

export interface Question extends Slide {
  imageUrl: string;
}

interface TestPrompt extends Question {
  labels: [SlideLabel];
}

export interface TestQuestion extends TestPrompt {
  options: { title: string[]; label: string[] };
}

interface TestCandidate {
  prompt: TestPrompt;
  titles: string[];
  sameImage: string[];
  otherImages: string[];
}

export interface TestSetup {
  candidates: TestCandidate[];
  maxOptions: number;
}

export const minTestOptions = 3;

declare global {
  interface Window {
    atlas?: { readQuestions: () => Promise<Question[]> };
  }
}

export async function readQuestions(signal: AbortSignal): Promise<Question[]> {
  if (window.atlas) return window.atlas.readQuestions();
  const response = await fetch('./pptx_extracted/slides.json', { signal });
  if (!response.ok) throw new Error(`slides.json returned HTTP ${response.status}`);
  const records: Slide[] = await response.json();
  return records.map(record => ({ ...record, imageUrl: new URL(record.image_path, response.url).href }));
}

export function answerKey(text: string) {
  return text.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
}

function uniqueAnswers(values: string[]) {
  const answers = new Map<string, string>();
  for (const value of values) {
    const key = answerKey(value);
    if (key && !answers.has(key)) answers.set(key, value);
  }
  return answers;
}

export function prepareTest(questions: Question[]): TestSetup {
  const imageGroups = new Map<string, Question[]>();
  for (const question of questions) {
    const group = imageGroups.get(question.image_path) ?? [];
    group.push(question);
    imageGroups.set(question.image_path, group);
  }

  const titlePool = uniqueAnswers(questions.map(question => question.slide_title));
  const labels = (group: Question[]) => group.flatMap(question => question.labels.map(({ label }) => label));
  const labelPool = uniqueAnswers(labels(questions));
  const candidates: TestCandidate[] = [];
  let maxOptions = titlePool.size;

  for (const group of imageGroups.values()) {
    const imageTitles = uniqueAnswers(group.map(question => question.slide_title));
    const imageLabels = uniqueAnswers(labels(group));
    const titles = Array.from(titlePool).filter(([key]) => !imageTitles.has(key)).map(([, title]) => title);
    const otherImages = Array.from(labelPool).filter(([key]) => !imageLabels.has(key)).map(([, label]) => label);
    for (const question of group) {
      for (const label of question.labels) {
        const key = answerKey(label.label);
        const sameImage = Array.from(imageLabels).filter(([option]) => option !== key).map(([, option]) => option);
        candidates.push({ prompt: { ...question, labels: [label] }, titles, sameImage, otherImages });
        maxOptions = Math.min(maxOptions, titles.length + 1, sameImage.length + otherImages.length + 1, 2 * otherImages.length + 1);
      }
    }
  }
  return { candidates, maxOptions: candidates.length ? maxOptions : 0 };
}

function shuffle<T>(deck: T[]): T[] {
  const shuffled = deck.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function createTestDeck(setup: TestSetup, optionCount: number): TestQuestion[] {
  return shuffle(setup.candidates.map(({ prompt, titles, sameImage, otherImages }) => {
    const distractors = optionCount - 1;
    // The correct answer occupies one of the same-image slots.
    const sameCount = Math.min(sameImage.length, Math.ceil(optionCount / 2) - 1);
    return {
      ...prompt,
      options: {
        title: shuffle([prompt.slide_title, ...shuffle(titles).slice(0, distractors)]),
        label: shuffle([
          prompt.labels[0].label,
          ...shuffle(sameImage).slice(0, sameCount),
          ...shuffle(otherImages).slice(0, distractors - sameCount),
        ]),
      },
    };
  }));
}
