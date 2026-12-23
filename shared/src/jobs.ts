export type JobSource = 'himalayas' | 'arbeitnow' | 'remoteok';

export interface TechJob {
  id: string;
  title: string;
  company: string;
  companyLogo?: string;
  location: string;
  remote: boolean;
  jobType?: string;
  category?: string;
  tags: string[];
  salary?: string;
  publishedAt: string;
  url: string;
  source: JobSource;
  sourceUrl: string;
}

export interface TechJobsResponse {
  jobs: TechJob[];
  total: number;
  cachedAt: string;
  sources: JobSource[];
}
