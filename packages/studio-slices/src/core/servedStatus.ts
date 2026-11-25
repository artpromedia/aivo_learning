export type StudioStatus = 'idle' | 'loading' | 'advancing' | 'error';

export interface StudioStatusAction {
  label: string;
  onPress: () => void;
  primary?: boolean;
}

export interface StudioStatusScreenProps {
  status: StudioStatus;
  retryable?: boolean;
  onRetry?: () => void;
  onBack?: () => void;
  backLabel?: string;
  title?: string;
  message?: string;
  messageRole?: 'status' | 'alert';
  focusTitle?: boolean;
  actions?: readonly StudioStatusAction[];
}

export function studioStatusCopy(status: StudioStatus) {
  switch (status) {
    case 'idle':
      return { title: 'Pick an assignment on Today to start.', message: '' };
    case 'error':
      return {
        title: "Let's get this ready",
        message: 'Your work is saved. Try again, or go back to Today.',
      };
    case 'advancing':
      return {
        title: 'Saving your place',
        message: 'Confirming your checked work…',
      };
    default:
      return {
        title: 'Opening your lesson',
        message: 'Getting your materials…',
      };
  }
}
