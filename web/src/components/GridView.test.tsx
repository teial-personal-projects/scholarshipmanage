import { MemoryRouter } from 'react-router-dom';
import toast from 'react-hot-toast';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import GridView from './GridView';
import { downloadApplicationsCsv } from '../utils/applicationCsv';

import type { ApplicationResponse } from '@scholarshipmanage/shared';

vi.mock('react-hot-toast', () => ({
  default: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('../utils/applicationCsv', () => ({
  downloadApplicationsCsv: vi.fn(),
}));

const makeApplication = (
  overrides: Partial<ApplicationResponse>,
): ApplicationResponse => ({
  id: 1,
  userId: 1,
  scholarshipName: 'Example Scholarship',
  organization: 'Example Org',
  targetType: 'Merit',
  status: 'Not Started',
  dueDate: '2026-07-20',
  createdAt: '2026-06-01T00:00:00Z',
  updatedAt: '2026-06-01T00:00:00Z',
  ...overrides,
});

function renderGrid(applications: ApplicationResponse[], onDelete?: (id: number) => Promise<void>) {
  return render(
    <MemoryRouter>
      <GridView applications={applications} onApplicationOpen={vi.fn()} onDelete={onDelete} />
    </MemoryRouter>,
  );
}

describe('GridView', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('defaults to all active applications with submitted applications hidden', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Future Scholarship',
        status: 'Not Started',
        dueDate: '2026-07-20',
      }),
      makeApplication({
        id: 2,
        scholarshipName: 'Submitted Scholarship',
        status: 'Submitted',
        dueDate: '2026-07-20',
      }),
    ]);

    expect(screen.getByLabelText('Filter by status')).toHaveValue('all');
    expect(screen.getByRole('option', { name: 'Active (1)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Dependencies (0)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Submitted (1)' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Show Submitted')).not.toBeInTheDocument();
    expect(screen.getAllByText('Future Scholarship').length).toBeGreaterThan(0);
    expect(screen.queryByText('Submitted Scholarship')).not.toBeInTheDocument();
  });

  it('filters not-started applications with the same count as the radar', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 21));
    renderGrid([
      makeApplication({ id: 1, scholarshipName: 'Future Scholarship', dueDate: '2026-07-20' }),
      makeApplication({ id: 2, scholarshipName: 'Urgent Scholarship', dueDate: '2026-06-28' }),
      makeApplication({
        id: 3,
        scholarshipName: 'Active Scholarship',
        status: 'In Progress',
        dueDate: '2026-07-20',
      }),
    ]);

    expect(screen.getByRole('option', { name: 'Dependencies (0)' })).toBeInTheDocument();
    expect(screen.getAllByText('Active Scholarship').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Future Scholarship').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Urgent Scholarship').length).toBeGreaterThan(0);

    expect(screen.getByRole('option', { name: 'Not Started (2)' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'notStarted' } });

    expect(screen.getAllByText('Future Scholarship').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Urgent Scholarship').length).toBeGreaterThan(0);
    expect(screen.queryByText('Active Scholarship')).not.toBeInTheDocument();

    vi.useRealTimers();
  });

  it('shows submitted applications through the submitted status chip', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Draft Scholarship',
        status: 'In Progress',
      }),
      makeApplication({
        id: 2,
        scholarshipName: 'Submitted Scholarship',
        status: 'Submitted',
      }),
    ]);

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'submitted' } });

    expect(screen.getAllByText('Submitted Scholarship').length).toBeGreaterThan(0);
    expect(screen.queryByText('Draft Scholarship')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Filter by status')).toHaveValue('submitted');
  });

  it('filters awarded applications separately from submitted applications', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Submitted Scholarship',
        status: 'Submitted',
      }),
      makeApplication({
        id: 2,
        scholarshipName: 'Awarded Scholarship',
        status: 'Awarded',
      }),
    ]);

    expect(screen.getByRole('option', { name: 'Submitted (1)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Awarded (1)' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'awarded' } });

    expect(screen.getAllByText('Awarded Scholarship').length).toBeGreaterThan(0);
    expect(screen.queryByText('Submitted Scholarship')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Filter by status')).toHaveValue('awarded');
  });

  it('exports every application matching the current filters', () => {
    const draftApplication = makeApplication({
      id: 1,
      scholarshipName: 'Draft Scholarship',
      status: 'In Progress',
    });
    const submittedApplication = makeApplication({
      id: 2,
      scholarshipName: 'Submitted Scholarship',
      status: 'Submitted',
    });
    renderGrid([draftApplication, submittedApplication]);

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'submitted' } });
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));

    expect(downloadApplicationsCsv).toHaveBeenCalledWith([submittedApplication]);
  });

  it('disables export when no applications match the current filters', () => {
    renderGrid([makeApplication({ scholarshipName: 'Only Scholarship' })]);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'no matches' } });

    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled();
  });

  it('can switch the date column from due date to updated date through sort by', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Older Update Scholarship',
        dueDate: '2026-07-20',
        updatedAt: '2026-06-01T00:00:00Z',
      }),
      makeApplication({
        id: 2,
        scholarshipName: 'Newer Update Scholarship',
        dueDate: '2026-07-21',
        updatedAt: '2026-06-10T00:00:00Z',
      }),
    ]);

    expect(screen.getByRole('button', { name: 'Due Date' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'updatedAt' } });

    expect(screen.getByRole('button', { name: 'Updated' })).toBeInTheDocument();
    expect(screen.getAllByText('06/10/2026').length).toBeGreaterThan(0);
    expect(screen.getAllByText('06/01/2026').length).toBeGreaterThan(0);

    const rowText = screen.getAllByRole('row').map((row) => row.textContent ?? '').join('\n');
    expect(rowText.indexOf('Newer Update Scholarship')).toBeLessThan(rowText.indexOf('Older Update Scholarship'));
  });

  it('filters by due date presets', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 21));
    renderGrid([
      makeApplication({ id: 1, scholarshipName: 'Soon Scholarship', dueDate: '2026-06-28' }),
      makeApplication({ id: 2, scholarshipName: 'Later Scholarship', dueDate: '2026-07-25' }),
    ]);

    fireEvent.change(screen.getByLabelText('Filter by due date'), { target: { value: 'next7' } });

    expect(screen.getAllByText('Soon Scholarship').length).toBeGreaterThan(0);
    expect(screen.queryByText('Later Scholarship')).not.toBeInTheDocument();

    vi.useRealTimers();
  });

  it('searches scholarship and organization names with partial matching', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'STEM Scholarship',
        organization: 'Northstar Foundation',
      }),
      makeApplication({
        id: 2,
        scholarshipName: 'Arts Award',
        organization: 'Microsoft',
      }),
    ]);

    fireEvent.change(screen.getByLabelText('Search scholarship or company'), { target: { value: 'soft' } });

    expect(screen.getAllByText('Arts Award').length).toBeGreaterThan(0);
    expect(screen.queryByText('STEM Scholarship')).not.toBeInTheDocument();
  });

  it('shows pending essay and recommendation counts in application rows', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Pending Work Scholarship',
        status: 'In Progress',
        essays: [
          { status: 'completed' },
          { status: 'not_started' },
        ],
        collaborations: [
          { collaborationType: 'recommendation', status: 'pending' },
        ],
      }),
    ]);

    expect(screen.getAllByText('Essays 1 left').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Recs 1 pending').length).toBeGreaterThan(0);
  });

  it('shows minimum amount in the grid without a desktop organization column', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Minimum Amount Scholarship',
        minAward: 2500,
        recommendationCount: 2,
        maxAward: 10000,
      }),
    ]);

    expect(screen.queryByRole('button', { name: 'Organization' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Min Amount' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recs' })).toBeInTheDocument();
    expect(screen.getAllByText('$2,500').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2').length).toBeGreaterThan(0);
    expect(screen.queryByText('$10,000')).not.toBeInTheDocument();
  });

  it('shows organization beneath the scholarship name in grid rows', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Named Scholarship',
        organization: 'Named Foundation',
      }),
      makeApplication({
        id: 2,
        scholarshipName: 'Hyundai Women in STEM',
        organization: null,
      }),
    ]);

    expect(screen.getAllByText('Named Foundation').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Hyundai').length).toBeGreaterThan(0);
  });

  it('shows scholarship and application links in grid rows and mobile cards', () => {
    renderGrid([
      makeApplication({
        scholarshipName: 'Linked Scholarship',
        orgWebsite: 'scholarships.example.org/opportunity',
        applicationLink: 'https://apply.example.org/form',
      }),
    ]);

    const scholarshipLinks = screen.getAllByRole('link', {
      name: 'Scholarship page for Linked Scholarship',
    });
    const applicationLinks = screen.getAllByRole('link', {
      name: 'Application site for Linked Scholarship',
    });

    expect(scholarshipLinks).toHaveLength(2);
    expect(applicationLinks).toHaveLength(2);
    expect(scholarshipLinks[0]).toHaveAttribute('href', 'https://scholarships.example.org/opportunity');
    expect(applicationLinks[0]).toHaveAttribute('href', 'https://apply.example.org/form');
    expect(scholarshipLinks[0]).toHaveAttribute('target', '_blank');
    expect(applicationLinks[0]).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('does not show resource links when an application has no URLs', () => {
    renderGrid([makeApplication({ scholarshipName: 'Unlinked Scholarship' })]);

    expect(screen.queryByRole('link', { name: /Unlinked Scholarship/ })).not.toBeInTheDocument();
  });

  it('shows delete controls when deletion is available', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Deletable Scholarship',
        status: 'Not Started',
      }),
    ], vi.fn());

    expect(screen.getByText('Actions')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Delete Deletable Scholarship' }).length).toBeGreaterThan(0);
  });

  it('shows an error toast when grid delete fails', async () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Failing Delete Scholarship',
        status: 'Not Started',
      }),
    ], vi.fn().mockRejectedValue(new Error('rate limited')));

    fireEvent.click(screen.getAllByRole('button', { name: 'Delete Failing Delete Scholarship' })[0]);

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Delete failed: We could not delete that application. Please try again.',
        { duration: 5000 },
      );
    });
  });

  it('includes pending recommendations in dependencies', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Recommendation Scholarship',
        status: 'In Progress',
        essays: [{ status: 'completed' }],
        collaborations: [{ collaborationType: 'recommendation', status: 'pending' }],
      }),
      makeApplication({
        id: 2,
        scholarshipName: 'Action Scholarship',
        status: 'In Progress',
        dueDate: '2026-07-21',
      }),
    ]);

    expect(screen.queryByRole('button', { name: /Waiting on others/ })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Dependencies (1)' })).toBeInTheDocument();
    expect(screen.getAllByText('Recommendation Scholarship').length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'needsAction' } });

    expect(screen.getAllByText('Recommendation Scholarship').length).toBeGreaterThan(0);
    expect(screen.queryByText('Waiting for recommendation')).not.toBeInTheDocument();
    expect(screen.getAllByText('Recs 1 pending').length).toBeGreaterThan(0);
    expect(screen.queryByText('Action Scholarship')).not.toBeInTheDocument();
  });

  it('includes pending essays and recommendations in dependencies even when not started', () => {
    renderGrid([
      makeApplication({
        id: 1,
        scholarshipName: 'Pending Essay Scholarship',
        status: 'Not Started',
        essays: [
          { status: 'not_started' },
        ],
        collaborations: [
          { collaborationType: 'recommendation', status: 'pending' },
        ],
      }),
      makeApplication({
        id: 2,
        scholarshipName: 'Plain Not Started Scholarship',
        status: 'Not Started',
      }),
    ]);

    expect(screen.getByRole('option', { name: 'Dependencies (1)' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'needsAction' } });

    expect(screen.getAllByText('Pending Essay Scholarship').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Essays 1 left').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Recs 1 pending').length).toBeGreaterThan(0);
    expect(screen.queryByText('Plain Not Started Scholarship')).not.toBeInTheDocument();
  });

  it('applies an external filter request from dashboard metrics', () => {
    render(
      <MemoryRouter>
        <GridView
          applications={[
            makeApplication({
              id: 1,
              scholarshipName: 'Draft Scholarship',
              status: 'In Progress',
            }),
            makeApplication({
              id: 2,
              scholarshipName: 'Submitted Scholarship',
              status: 'Submitted',
            }),
          ]}
          onApplicationOpen={vi.fn()}
          filterRequest={{
            id: 1,
            statusFilter: 'submitted',
            dueDateFilter: 'all',
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('Filter by status')).toHaveValue('submitted');
    expect(screen.getAllByText('Submitted Scholarship').length).toBeGreaterThan(0);
    expect(screen.queryByText('Draft Scholarship')).not.toBeInTheDocument();
  });
});
