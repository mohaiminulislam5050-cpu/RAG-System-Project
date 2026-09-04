import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChatPanel from './ChatPanel';

describe('ChatPanel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('restores a conversation after Ask AI is unmounted and mounted again', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          'data: {"choices":[{"delta":{"content":"The saved answer."}}]}\n\n',
          { status: 200 }
        )
      )
    );

    const firstVisit = render(<ChatPanel onDocumentSelect={vi.fn()} />);
    await user.type(screen.getByPlaceholderText('Type your message...'), 'What is the policy?');
    await user.click(screen.getByRole('button', { name: /send/i }));

    await waitFor(() => {
      expect(screen.getByText('What is the policy?')).toBeInTheDocument();
      expect(screen.getByText('The saved answer.')).toBeInTheDocument();
      expect(window.sessionStorage.getItem('ask-my-doc:chat-state:v1')).toContain('The saved answer.');
    });

    // Navigating to Knowledge Base unmounts the Ask AI route.
    firstVisit.unmount();
    render(<ChatPanel onDocumentSelect={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('What is the policy?')).toBeInTheDocument();
      expect(screen.getByText('The saved answer.')).toBeInTheDocument();
    });
  });
});
