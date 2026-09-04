import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/Header', () => ({
  default: () => <header>Header</header>,
}));

import HomePage from './page';

describe('Ask AI document selector', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows a document that was ingested into the knowledge base', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.endsWith('/api/documents')) {
          return new Response(
            JSON.stringify([
              {
                id: 'document-1',
                title: 'Ingested compliance policy',
                source_type: 'pdf',
                created_at: '2026-09-03T00:00:00Z',
                chunks_count: 1,
              },
            ]),
            { status: 200 }
          );
        }

        return new Response(
          JSON.stringify({
            document: {
              id: 'document-1',
              title: 'Ingested compliance policy',
              source_type: 'pdf',
              created_at: '2026-09-03T00:00:00Z',
              chunks_count: 1,
            },
            chunks: [
              {
                id: 'chunk-1',
                document_id: 'document-1',
                content: 'Stored document content',
                chunk_index: 0,
                page_number: 1,
              },
            ],
          }),
          { status: 200 }
        );
      })
    );

    render(<HomePage />);

    const selector = screen.getByLabelText('Knowledge base document');
    await waitFor(() => {
      expect(within(selector).getByRole('option', { name: 'Ingested compliance policy' })).toBeInTheDocument();
      expect(selector).toHaveValue('document-1');
    });
  });
});
