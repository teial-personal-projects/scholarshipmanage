import { ExternalLink } from 'lucide-react';
import type { ApplicationResponse } from '@scholarshipmanage/shared';

function getExternalUrl(value: string | null | undefined): string | undefined {
  const url = value?.trim();
  if (!url) return undefined;
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
}

export default function ApplicationResourceLinks({
  application,
}: {
  application: Pick<ApplicationResponse, 'scholarshipName' | 'orgWebsite' | 'applicationLink'>;
}) {
  const scholarship = getExternalUrl(application.orgWebsite);
  const portal = getExternalUrl(application.applicationLink);
  const links = [
    { href: scholarship, label: 'Scholarship page' },
    { href: portal === scholarship ? undefined : portal, label: 'Application site' },
  ];

  if (!scholarship && !portal) return null;

  return (
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
      {links.map(({ href, label }) => href && (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="pointer-events-auto inline-flex items-center gap-1 rounded-sm text-xs font-semibold text-brand-700 underline underline-offset-2 focus-visible:outline-2"
          aria-label={`${label} for ${application.scholarshipName}`}
          onClick={(event) => event.stopPropagation()}
        >
          {label}
          <ExternalLink size={12} aria-hidden />
        </a>
      ))}
    </div>
  );
}
