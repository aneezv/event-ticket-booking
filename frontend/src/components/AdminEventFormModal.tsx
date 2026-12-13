import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  adminEventFormSchema,
  type AdminEventFormValues,
} from '../schemas/admin-event.schema';
import { uploadEventImage } from '../services/uploads.api';
import type { CreateEventInput, PublicEvent } from '../types/event.types';
import {
  dateTimeLocalToIso,
  resolveEventImageUrl,
  toDateTimeLocalInputValue,
} from '../utils/event-helpers';
import { ErrorAlert } from './ErrorAlert';
import { FormInput } from './FormInput';

interface AdminEventFormModalProps {
  event: PublicEvent | null;
  isOpen: boolean;
  isSubmitting: boolean;
  errorMessage?: string | null;
  availableCategories?: string[];
  onClose: () => void;
  onSubmit: (payload: CreateEventInput) => void;
}

const DEFAULT_CATEGORIES = ['concert', 'conference', 'sports', 'theatre'];
const CUSTOM_CATEGORY_VALUE = '__custom__';

const EMPTY_DEFAULTS: AdminEventFormValues = {
  eventCode: '',
  name: '',
  description: '',
  imageUrl: '',
  venue: '',
  category: '',
  dateTime: '',
  ticketPrice: 0,
  seatsAvailable: 0,
};

function buildCategoryOptions(extraCategories: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of [...DEFAULT_CATEGORIES, ...extraCategories]) {
    const trimmed = raw.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }

  return result;
}

/**
 * Accessible modal dialog for creating or editing events with category select/custom input,
 * image file upload, hidden imageUrl state, and sticky header/footer actions.
 */
export function AdminEventFormModal({
  event,
  isOpen,
  isSubmitting,
  errorMessage,
  availableCategories = [],
  onClose,
  onSubmit,
}: AdminEventFormModalProps) {
  const isEditMode = event !== null;
  const eventCodeInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const categoryOptions = buildCategoryOptions(availableCategories);
  const sessionKey = isOpen ? (event?.id ?? 'create') : 'closed';
  const [prevSessionKey, setPrevSessionKey] = useState(sessionKey);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const isBusy = isSubmitting || isUploading;

  if (sessionKey !== prevSessionKey) {
    setPrevSessionKey(sessionKey);
    setIsUploading(false);
    setUploadPercent(0);
    setUploadError(null);
    const hasCustomInitialCategory = Boolean(
      event?.category &&
      !categoryOptions.some(
        (opt) => opt.toLowerCase() === event.category.trim().toLowerCase(),
      ),
    );
    setIsCustomCategory(hasCustomInitialCategory);
  }

  const {
    control,
    register,
    reset,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<AdminEventFormValues>({
    resolver: zodResolver(adminEventFormSchema),
    defaultValues: EMPTY_DEFAULTS,
  });

  const watchedImageUrl = useWatch({ control, name: 'imageUrl' }) ?? '';
  const watchedCategory = useWatch({ control, name: 'category' }) ?? '';
  const hasSelectedImage = watchedImageUrl.trim().length > 0;
  const previewSrc = hasSelectedImage
    ? resolveEventImageUrl(watchedImageUrl, watchedCategory)
    : null;

  const matchedCategoryOption =
    categoryOptions.find(
      (opt) => opt.toLowerCase() === watchedCategory.trim().toLowerCase(),
    ) ?? '';
  const selectValue = isCustomCategory
    ? CUSTOM_CATEGORY_VALUE
    : matchedCategoryOption;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (event) {
      reset({
        eventCode: event.eventCode,
        name: event.name,
        description: event.description ?? '',
        imageUrl: event.imageUrl ?? '',
        venue: event.venue,
        category: event.category,
        dateTime: toDateTimeLocalInputValue(event.dateTime),
        ticketPrice: Number(event.ticketPrice),
        seatsAvailable: event.seatsAvailable,
      });
    } else {
      reset(EMPTY_DEFAULTS);
    }

    eventCodeInputRef.current?.focus();
  }, [isOpen, event, reset]);

  // Cancels an in-flight upload when the modal switches event, closes, or unmounts,
  // so a late response cannot land in the next form session.
  useEffect(
    () => () => {
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
    },
    [sessionKey],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) {
    return null;
  }

  const { ref: registerEventCodeRef, ...eventCodeFieldProps } =
    register('eventCode');

  const handleClose = () => {
    if (!isBusy) {
      onClose();
    }
  };

  const handleCategorySelectChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const nextValue = e.target.value;
    if (nextValue === CUSTOM_CATEGORY_VALUE) {
      setIsCustomCategory(true);
      setValue('category', '', { shouldValidate: false, shouldDirty: true });
      return;
    }
    setIsCustomCategory(false);
    setValue('category', nextValue, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const handleImageUpload = async (
    eventInput: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = eventInput.target.files?.[0];
    if (!file) {
      return;
    }

    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    setUploadError(null);
    setUploadPercent(0);
    setIsUploading(true);
    try {
      const uploadedUrl = await uploadEventImage(
        file,
        (percent) => {
          if (!controller.signal.aborted) {
            setUploadPercent(percent);
          }
        },
        controller.signal,
      );
      setValue('imageUrl', uploadedUrl, {
        shouldValidate: true,
        shouldDirty: true,
      });
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }
      setUploadError(
        err instanceof Error ? err.message : 'Failed to upload image',
      );
    } finally {
      eventInput.target.value = '';
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
        setIsUploading(false);
      }
    }
  };

  const handleRemoveImage = () => {
    setUploadError(null);
    setValue('imageUrl', '', {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const submitForm = (values: AdminEventFormValues) => {
    if (isBusy) {
      return;
    }

    const trimmedDescription = values.description?.trim() ?? '';
    const trimmedImageUrl = values.imageUrl?.trim() ?? '';

    onSubmit({
      ...values,
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
      imageUrl: trimmedImageUrl.length > 0 ? trimmedImageUrl : null,
      dateTime: dateTimeLocalToIso(values.dateTime),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-event-modal-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-3xl border border-border bg-prestiva-card shadow-lg"
      >
        <div className="shrink-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2
              id="admin-event-modal-title"
              className="text-xl font-semibold text-ink"
            >
              {isEditMode ? 'Edit Event' : 'Create Event'}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              {isEditMode
                ? 'Update event metadata, pricing, or available seats.'
                : 'Publish a new event to the catalog.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded-full border border-border p-1.5 text-muted hover:text-ink disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(submitForm)}
          noValidate
          className="flex flex-1 flex-col min-h-0 overflow-hidden"
        >
          <input type="hidden" {...register('imageUrl')} />
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4">
            <ErrorAlert message={errorMessage} />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                id="admin-event-code"
                label="Event Code"
                type="text"
                placeholder="EVT-2027-001"
                disabled={isBusy}
                error={errors.eventCode?.message}
                {...eventCodeFieldProps}
                ref={(element) => {
                  registerEventCodeRef(element);
                  eventCodeInputRef.current = element;
                }}
              />
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-event-category"
                  className="block text-sm font-medium text-ink"
                >
                  Category
                </label>
                <select
                  id="admin-event-category"
                  value={selectValue}
                  disabled={isBusy}
                  aria-invalid={
                    !isCustomCategory && errors.category ? 'true' : 'false'
                  }
                  aria-describedby={
                    !isCustomCategory && errors.category
                      ? 'admin-event-category-error'
                      : undefined
                  }
                  onChange={handleCategorySelectChange}
                  className={`w-full rounded-2xl border bg-surface px-4 py-2.5 text-sm text-ink capitalize focus:outline-none focus:ring-2 focus:ring-charcoal/15 transition ${
                    !isCustomCategory && errors.category
                      ? 'border-rose-400'
                      : 'border-border focus:border-ink'
                  }`}
                >
                  <option value="">Select category...</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat} className="capitalize">
                      {cat}
                    </option>
                  ))}
                  <option value={CUSTOM_CATEGORY_VALUE}>
                    Custom category...
                  </option>
                </select>
                {!isCustomCategory && errors.category && (
                  <p
                    id="admin-event-category-error"
                    className="text-xs text-rose-600"
                  >
                    {errors.category.message}
                  </p>
                )}
              </div>
            </div>

            {isCustomCategory && (
              <FormInput
                id="admin-event-custom-category"
                label="Custom Category"
                type="text"
                placeholder="e.g. workshop"
                disabled={isBusy}
                error={errors.category?.message}
                {...register('category')}
              />
            )}

            <FormInput
              id="admin-event-name"
              label="Event Name"
              type="text"
              placeholder="Golden Hour Festival"
              disabled={isBusy}
              error={errors.name?.message}
              {...register('name')}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="admin-event-description"
                className="block text-sm font-medium text-ink"
              >
                Description
              </label>
              <textarea
                id="admin-event-description"
                rows={3}
                maxLength={1000}
                placeholder="Describe what guests can expect at this event..."
                disabled={isBusy}
                aria-invalid={errors.description ? 'true' : 'false'}
                aria-describedby={
                  errors.description
                    ? 'admin-event-description-error'
                    : undefined
                }
                className={`w-full rounded-2xl border bg-surface px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-charcoal/15 transition ${
                  errors.description
                    ? 'border-rose-400'
                    : 'border-border focus:border-ink'
                }`}
                {...register('description')}
              />
              {errors.description && (
                <p
                  id="admin-event-description-error"
                  className="text-xs text-rose-600"
                >
                  {errors.description.message}
                </p>
              )}
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-surface/60 p-4">
              <div className="flex items-start gap-3">
                {previewSrc ? (
                  <img
                    src={previewSrc}
                    alt="Event image preview"
                    className="h-16 w-24 shrink-0 rounded-xl border border-border bg-card object-cover"
                  />
                ) : (
                  <div className="h-16 w-24 shrink-0 rounded-xl border border-dashed border-border bg-card flex items-center justify-center px-1.5 text-center">
                    <span className="text-[11px] font-medium leading-tight text-muted">
                      No image selected
                    </span>
                  </div>
                )}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <label
                    htmlFor="admin-event-image-file"
                    className="block text-sm font-medium text-ink"
                  >
                    Event Image
                  </label>
                  <input
                    id="admin-event-image-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={isBusy}
                    onChange={handleImageUpload}
                    className="block w-full text-xs text-muted file:mr-3 file:rounded-full file:border file:border-border file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-ink hover:file:bg-canvas disabled:opacity-50 cursor-pointer"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-muted">
                      {isUploading
                        ? uploadPercent < 100
                          ? `Uploading image... ${uploadPercent}%`
                          : 'Processing image on server...'
                        : 'PNG, JPEG, or WEBP up to 5 MB.'}
                    </p>
                    {watchedImageUrl.trim().length > 0 && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={handleRemoveImage}
                        className="shrink-0 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-ink hover:bg-canvas disabled:opacity-50 transition cursor-pointer"
                      >
                        Remove image
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <ErrorAlert message={uploadError} />
              {errors.imageUrl && (
                <p className="text-xs text-rose-600">
                  {errors.imageUrl.message}
                </p>
              )}
            </div>

            <FormInput
              id="admin-event-venue"
              label="Venue"
              type="text"
              placeholder="Rooftop, New York"
              disabled={isBusy}
              error={errors.venue?.message}
              {...register('venue')}
            />

            <FormInput
              id="admin-event-datetime"
              label="Date & Time"
              type="datetime-local"
              disabled={isBusy}
              error={errors.dateTime?.message}
              {...register('dateTime')}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput
                id="admin-event-price"
                label="Ticket Price (₹)"
                type="number"
                min="0"
                step="0.01"
                disabled={isBusy}
                error={errors.ticketPrice?.message}
                {...register('ticketPrice', { valueAsNumber: true })}
              />
              <FormInput
                id="admin-event-seats"
                label="Seats Available"
                type="number"
                min="0"
                step="1"
                disabled={isBusy}
                error={errors.seatsAvailable?.message}
                {...register('seatsAvailable', { valueAsNumber: true })}
              />
            </div>
          </div>

          <div className="shrink-0 bg-card border-t border-border px-6 py-3.5 flex items-center justify-end gap-3">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleClose}
              className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-canvas disabled:opacity-40 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="rounded-full bg-prestiva-cta px-5 py-2 text-sm font-medium text-white disabled:opacity-60 transition cursor-pointer"
            >
              {isSubmitting
                ? 'Saving...'
                : isEditMode
                  ? 'Save Changes'
                  : 'Create Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
