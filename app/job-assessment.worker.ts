import { assessJob } from '@/lib/assessment-engine';
import type { Job, JobAssessmentResult, UserProfileAssessment } from '@/lib/types';

type AssessmentWorkerRequest = {
  items: Array<{ job: Job; matchingConnectionsCount: number }>;
  profile: UserProfileAssessment;
};

type AssessmentWorkerResponse = { results: Array<{ id: string; result: JobAssessmentResult }> };

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<AssessmentWorkerRequest>) => void) | null;
  postMessage: (message: AssessmentWorkerResponse) => void;
};

workerScope.onmessage = (event) => {
  const { items, profile } = event.data;
  const results = items.map((item) => ({
    id: item.job.id,
    result: assessJob(item.job, profile, item.matchingConnectionsCount)
  }));
  // Send one batch so React only needs one state update for this assessment run.
  workerScope.postMessage({ results });
  self.close();
};
