import { assessJob } from '@/lib/assessment-engine';
import type { Job, JobAssessmentResult, UserProfileAssessment } from '@/lib/types';

type AssessmentWorkerRequest = {
  items: Array<{ job: Job; matchingConnectionsCount: number }>;
  profile: UserProfileAssessment;
};

type AssessmentWorkerResponse = { id: string; result: JobAssessmentResult };

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<AssessmentWorkerRequest>) => void) | null;
  postMessage: (message: AssessmentWorkerResponse) => void;
};

workerScope.onmessage = (event) => {
  const { items, profile } = event.data;
  for (const item of items) {
    const result = assessJob(item.job, profile, item.matchingConnectionsCount);
    workerScope.postMessage({ id: item.job.id, result });
  }
};
