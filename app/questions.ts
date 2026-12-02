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

export interface TestQuestion extends Question {
  labels: [SlideLabel];
}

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

export function createTestDeck(questions: Question[]): TestQuestion[] {
  return questions.flatMap(question => question.labels.map<TestQuestion>(label => ({ ...question, labels: [label] })));
}

export function shuffle<T>(deck: T[]): T[] {
  const shuffled = deck.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
