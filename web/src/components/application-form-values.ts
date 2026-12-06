import type { TApplicationStatus, TTargetType } from '@scholarshipmanage/shared';

export interface ApplicationFormValues {
  scholarshipName: string;
  organization: string;
  openDate: string;
  dueDate: string;
  submissionDate: string;
  status: TApplicationStatus;
  targetType: TTargetType | '';
  renewable: boolean;
  renewableTerms: string;
  minAward: string;
  recommendationCount: string;
  maxAward: string;
  platform: string;
  theme: string;
  orgWebsite: string;
  applicationLink: string;
  requirements: string;
}

export const EMPTY_FORM_VALUES: ApplicationFormValues = {
  scholarshipName: '',
  organization: '',
  openDate: '',
  dueDate: '',
  submissionDate: '',
  status: 'Not Started',
  targetType: '',
  renewable: false,
  renewableTerms: '',
  minAward: '',
  recommendationCount: '0',
  maxAward: '',
  platform: '',
  theme: '',
  orgWebsite: '',
  applicationLink: '',
  requirements: '',
};
