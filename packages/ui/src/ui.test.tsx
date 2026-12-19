// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Badge, Button, Card, Container, Input } from './index.js';

describe('@platform/ui', () => {
  it('renders Button with accessible loading and click behavior', () => {
    const onClick = vi.fn();
    const { rerender } = render(<Button onClick={onClick}>Add to Bag</Button>);

    const btn = screen.getByRole('button', { name: 'Add to Bag' });
    expect(btn).toHaveAttribute('type', 'button');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button loading onClick={onClick}>
        Saving
      </Button>,
    );
    const loadingBtn = screen.getByRole('button', { name: 'Saving' });
    expect(loadingBtn).toBeDisabled();
    expect(loadingBtn).toHaveAttribute('aria-busy', 'true');
  });

  it('wires Input label, helperText, and accessible error alert', () => {
    const { rerender } = render(
      <Input label="Email Address" required helperText="We never share your email." />,
    );
    const input = screen.getByLabelText(/Email Address/);
    expect(input).toBeRequired();
    expect(screen.getByText('We never share your email.')).toBeInTheDocument();

    rerender(<Input label="Email Address" error="Invalid email format" />);
    const errored = screen.getByLabelText(/Email Address/);
    expect(errored).toHaveAttribute('aria-invalid', 'true');
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Invalid email format');
    expect(errored.getAttribute('aria-describedby')).toContain(alert.id);
  });

  it('renders Badge, Card, and Container primitives', () => {
    render(
      <Container width="narrow">
        <Card variant="elevated" padding="lg">
          <Badge variant="success">In Stock</Badge>
          <p>Reusable primitive content</p>
        </Card>
      </Container>,
    );

    expect(screen.getByText('In Stock')).toBeInTheDocument();
    expect(screen.getByText('Reusable primitive content')).toBeInTheDocument();
  });
});
