import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormInput } from '../../src/components/FormInput';

describe('FormInput', () => {
  it('preserves base classes when a custom className is provided', () => {
    render(
      <FormInput
        id="custom-field"
        label="Custom Field"
        className="custom-test-class"
      />,
    );

    const input = screen.getByLabelText('Custom Field');
    expect(input).toHaveClass('w-full', 'rounded-2xl', 'custom-test-class');
  });

  it('links error message to input via aria-describedby', () => {
    render(
      <FormInput
        id="email-field"
        label="Email"
        error="Valid email is required"
      />,
    );

    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'email-field-error');
    expect(input).toHaveAccessibleDescription('Valid email is required');
  });

  it('applies pr-11 and hides toggle icon from screen readers only for password toggles', () => {
    const { rerender } = render(
      <FormInput
        id="secret-field"
        label="Password"
        type="password"
        enablePasswordToggle
      />,
    );

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveClass('pr-11');
    const toggleBtn = screen.getByRole('button', { name: /show password/i });
    const icon = toggleBtn.querySelector('svg');
    expect(icon).toHaveAttribute('aria-hidden', 'true');

    rerender(
      <FormInput
        id="plain-field"
        label="Plain"
        type="text"
        enablePasswordToggle
      />,
    );

    expect(screen.getByLabelText('Plain')).not.toHaveClass('pr-11');
  });
});
