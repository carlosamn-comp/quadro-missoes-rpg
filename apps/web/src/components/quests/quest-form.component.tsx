import { Button } from '@atomic/atm.button';
import { TextAreaInput, TextInput } from '@atomic/atm.text-input';
import { InputLabel } from '@atomic/atm.typography';
import { Col, Grid } from '@atomic/obj.grid';
import type { QuestDifficulty, QuestInput, QuestStatus } from '@domain/model/quest.model';
import { type FormEvent, useRef, useState } from 'react';
import { QUEST_DIFFICULTY_LABEL, QUEST_STATUS_COLUMNS } from './quest-presentation';

const TITLE_MAX_LENGTH = 200;
const DESCRIPTION_MAX_LENGTH = 5000;
const TITLE_REQUIRED_MESSAGE = 'Informe o título da missão.';
const DESCRIPTION_REQUIRED_MESSAGE = 'Informe a descrição da missão.';

export interface QuestFormValues extends QuestInput {
  status?: QuestStatus;
}

interface QuestFormProps {
  initialValues: QuestFormValues;
  submitLabel: string;
  onSubmit: (input: QuestFormValues) => Promise<boolean>;
  isSubmitting: boolean;
  onValuesChange?: (values: QuestFormValues) => void;
  errorMessage?: string | null;
}

export function QuestForm(props: QuestFormProps) {
  const [values, setValues] = useState<QuestFormValues>(() => ({
    ...props.initialValues,
    difficulty: props.initialValues.difficulty ?? 'normal',
  }));
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  // Errors only show after a submit attempt, so an untouched form doesn't open already flagged.
  const titleError = submitAttempted && !values.title.trim() ? TITLE_REQUIRED_MESSAGE : undefined;
  const descriptionError = submitAttempted && !values.description.trim() ? DESCRIPTION_REQUIRED_MESSAGE : undefined;

  const updateValues = (updates: Partial<QuestFormValues>) => {
    const nextValues = { ...values, ...updates };
    setValues(nextValues);
    props.onValuesChange?.(nextValues);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitAttempted(true);
    if (!values.title.trim()) {
      titleRef.current?.focus();
      return;
    }
    if (!values.description.trim()) {
      descriptionRef.current?.focus();
      return;
    }
    if (props.isSubmitting) {
      return;
    }

    const succeeded = await props.onSubmit({
      title: values.title.trim(),
      description: values.description.trim(),
      difficulty: values.difficulty,
      ...(values.status !== undefined && { status: values.status }),
    });
    if (succeeded) {
      updateValues({ title: '', description: '', difficulty: 'normal' });
      setSubmitAttempted(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Grid>
        <Col sm={12} className="mb-md">
          <InputLabel htmlFor="quest-title">Título da missão</InputLabel>
          <TextInput
            ref={titleRef}
            id="quest-title"
            value={values.title}
            onChange={eventOrValue =>
              updateValues({
                title: typeof eventOrValue === 'string' ? eventOrValue : eventOrValue.target.value,
              })
            }
            maxLength={TITLE_MAX_LENGTH}
            placeholder="Enfrentar o dragão"
            required
            invalid={!!titleError}
            aria-invalid={!!titleError}
            aria-describedby={titleError ? 'quest-title-error' : undefined}
            className="bg-pergaminho-campo dark:border-neutral-soft dark:bg-pergaminho-campo dark:placeholder:text-tinta-3 dark:aria-[invalid=true]:border-feedback-danger-soft dark:aria-[invalid=true]:text-feedback-danger-soft"
          />
          {titleError && (
            <p id="quest-title-error" className="text-feedback-danger mt-xs text-sm dark:text-feedback-danger-soft">
              {titleError}
            </p>
          )}
        </Col>
        <Col sm={12} className="mb-md">
          <InputLabel htmlFor="quest-description">Descrição</InputLabel>
          <TextAreaInput
            ref={descriptionRef}
            id="quest-description"
            value={values.description}
            onChange={event => updateValues({ description: event.target.value })}
            maxLength={DESCRIPTION_MAX_LENGTH}
            rows={4}
            placeholder="Derrote a fera nas montanhas ao norte e traga prova da vitória."
            required
            invalid={!!descriptionError}
            aria-invalid={!!descriptionError}
            aria-describedby={descriptionError ? 'quest-description-error' : undefined}
            className="bg-pergaminho-campo dark:border-neutral-soft dark:bg-pergaminho-campo dark:placeholder:text-tinta-3 dark:aria-[invalid=true]:border-feedback-danger-soft dark:aria-[invalid=true]:text-feedback-danger-soft"
          />
          {descriptionError && (
            <p
              id="quest-description-error"
              className="text-feedback-danger mt-xs text-sm dark:text-feedback-danger-soft">
              {descriptionError}
            </p>
          )}
        </Col>
        <Col sm={12} className="mb-md">
          <InputLabel htmlFor="quest-difficulty">Dificuldade</InputLabel>
          <select
            id="quest-difficulty"
            value={values.difficulty}
            onChange={event => updateValues({ difficulty: event.target.value as QuestDifficulty })}
            className="border-background-strong bg-pergaminho-campo text-neutral-strong font-primary h-[44px] w-full rounded-[4px] border px-sm text-sm focus:ring-2 focus:ring-primary/50 focus:outline-hidden dark:border-neutral-soft">
            {Object.entries(QUEST_DIFFICULTY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Col>
        {props.initialValues.status !== undefined && (
          <Col sm={12} className="mb-md">
            <InputLabel htmlFor="quest-status">Status</InputLabel>
            <select
              id="quest-status"
              value={values.status}
              onChange={event => updateValues({ status: event.target.value as QuestStatus })}
              className="border-background-strong bg-pergaminho-campo text-neutral-strong font-primary h-[44px] w-full rounded-[4px] border px-sm text-sm focus:ring-2 focus:ring-primary/50 focus:outline-hidden dark:border-neutral-soft">
              {QUEST_STATUS_COLUMNS.map(column => (
                <option key={column.status} value={column.status}>
                  {column.title}
                </option>
              ))}
            </select>
          </Col>
        )}
        <Col sm={12}>
          <Button type="submit" variant="cta" expanded loading={props.isSubmitting}>
            {props.submitLabel}
          </Button>
        </Col>
        {props.errorMessage && (
          <Col sm={12} className="mt-sm">
            <p role="alert" className="text-feedback-danger text-sm dark:text-feedback-danger-soft">
              {props.errorMessage}
            </p>
          </Col>
        )}
      </Grid>
    </form>
  );
}
