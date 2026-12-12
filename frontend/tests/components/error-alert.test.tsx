import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ErrorAlert } from '../../src/components/ErrorAlert';

describe('ErrorAlert', () => {
  it('renders nothing when message is absent or blank', () => {
    const { container, rerender } = render(<ErrorAlert />);
    expect(container.firstChild).toBeNull();

    rerender(<ErrorAlert message="" />);
    expect(container.firstChild).toBeNull();
  });

  it('renders an accessible alert banner with the error message', () => {
    render(<ErrorAlert message="Invalid credentials" />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Invalid credentials');
  });
});
