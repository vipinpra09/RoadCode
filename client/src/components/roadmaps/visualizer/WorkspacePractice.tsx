import { useMutation } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { apiRequest } from '../../../lib/api';
import { queryClient } from '../../../lib/queryClient';
import type { TopicDetail } from '../../../pages/RoadmapDetailPage';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';

interface Quiz {
  id: string;
  title: string;
  questions: { id: string; prompt: string; options: string[] }[];
}

interface QuizResult {
  attempt: { score: number; totalQuestions: number };
  evaluated: {
    questionId: string;
    correctAnswer: string;
    explanation: string;
    isCorrect: boolean;
  }[];
}

export function WorkspacePractice({
  roadmapId,
  topic,
  onOpenQuiz,
}: {
  roadmapId: string;
  topic: TopicDetail;
  onOpenQuiz: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const generate = useMutation({
    mutationFn: () =>
      apiRequest<{ quiz: Quiz }>('/ai/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          roadmapId,
          topicId: topic.id,
          difficulty: topic.difficulty,
          questionCount: 5,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai', 'quizzes'] });
      queryClient.invalidateQueries({ queryKey: ['ai', 'status'] });
    },
  });
  const grade = useMutation({
    mutationFn: (quiz: Quiz) =>
      apiRequest<QuizResult>(`/ai/quizzes/${quiz.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          answers: quiz.questions.map((question) => ({
            questionId: question.id,
            answer: answers[question.id] ?? '',
          })),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai', 'quizzes'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    },
  });
  const quiz = generate.data?.quiz;
  const error = generate.error ?? grade.error;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-bold">Practice questions</h3>
      {!quiz && (
        <p className="text-sm text-[var(--rc-text-secondary)]">
          Generate five questions to check your understanding of this topic.
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-[var(--rc-danger-border)] bg-[var(--rc-danger-bg)] p-3 text-sm text-[var(--rc-danger-text)]"
        >
          {error.message}
        </p>
      )}
      {quiz && (
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            grade.mutate(quiz);
          }}
        >
          <p className="break-words text-sm font-semibold">{quiz.title}</p>
          {grade.data && (
            <p
              role="status"
              className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-wash)] p-3 text-sm font-semibold text-[var(--rc-primary)]"
            >
              Score {grade.data.attempt.score}/{grade.data.attempt.totalQuestions}
            </p>
          )}
          {quiz.questions.map((question, index) => {
            const result = grade.data?.evaluated.find((item) => item.questionId === question.id);
            return (
              <fieldset
                key={question.id}
                disabled={grade.isPending || Boolean(grade.data)}
                className="min-w-0 space-y-2"
              >
                <legend className="mb-2 w-full break-words text-sm font-semibold">
                  {index + 1}. {question.prompt}
                </legend>
                {question.options?.length ? (
                  question.options.map((option) => (
                    <label
                      key={option}
                      className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--rc-border)] bg-[var(--rc-surface)] px-2 py-1.5 text-sm text-[var(--rc-text)]"
                    >
                      <input
                        type="radio"
                        name={question.id}
                        value={option}
                        checked={answers[question.id] === option}
                        onChange={() => setAnswers({ ...answers, [question.id]: option })}
                        className="shrink-0 accent-[var(--rc-primary)]"
                      />
                      <span className="min-w-0 break-words">{option}</span>
                    </label>
                  ))
                ) : (
                  <Input
                    aria-label={`Answer to question ${index + 1}`}
                    value={answers[question.id] ?? ''}
                    onChange={(event) =>
                      setAnswers({ ...answers, [question.id]: event.target.value })
                    }
                  />
                )}
                {result && (
                  <div className="rounded-lg border border-[var(--rc-border)] bg-[var(--rc-bg-secondary)] p-2 text-xs text-[var(--rc-text)]">
                    <p className="flex items-center gap-1 font-semibold">
                      {result.isCorrect ? (
                        <CheckCircle2 size={14} className="text-[var(--rc-success)]" />
                      ) : (
                        <XCircle size={14} className="text-[var(--rc-error)]" />
                      )}
                      {result.isCorrect ? 'Correct' : 'Review this answer'}
                    </p>
                    <p className="mt-1 break-words">Answer: {result.correctAnswer}</p>
                    <p className="mt-1 break-words">{result.explanation}</p>
                  </div>
                )}
              </fieldset>
            );
          })}
          {!grade.data && (
            <Button type="submit" loading={grade.isPending} className="w-full">
              Submit answers
            </Button>
          )}
        </form>
      )}
      {(!quiz || grade.data) && (
        <Button
          className="w-full"
          loading={generate.isPending}
          onClick={() => {
            grade.reset();
            setAnswers({});
            generate.mutate();
          }}
        >
          <BookOpen size={16} /> {quiz ? 'Generate another quiz' : 'Generate practice quiz'}
        </Button>
      )}
      <Button variant="ghost" className="w-full" onClick={onOpenQuiz}>
        Open quiz workspace
      </Button>
    </div>
  );
}
