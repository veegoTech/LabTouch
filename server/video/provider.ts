/**
 * LabTouch — External AI Video Provider Integration Layer (Mode B)
 * Strictly backend-only credentials via environment variables.
 * Never fabricates imaginary provider APIs or claims unconfigured providers work.
 */

import { type ExternalVideoProviderStatus, type VideoPlanResult, type VideoRenderJob } from './types.js';

const SUPPORTED_EXTERNAL_PROVIDERS = new Set<string>([]);
const renderJobs = new Map<string, VideoRenderJob>();
const MAX_JOBS = 60;

/**
 * Inspect environment variables without ever exposing secret values.
 */
export function getExternalVideoProviderStatus(): ExternalVideoProviderStatus {
  const configuredName = (process.env.VIDEO_PROVIDER || '').trim().toLowerCase();
  const hasKey = Boolean(
    (process.env.VIDEO_PROVIDER_API_KEY || '').trim() ||
      (process.env.EXTERNAL_VIDEO_API_KEY || '').trim(),
  );

  if (configuredName && SUPPORTED_EXTERNAL_PROVIDERS.has(configuredName) && hasKey) {
    return {
      configured: true,
      provider_name: configuredName,
      mode_available: true,
      message: `External video provider "${configuredName}" is configured.`,
      downloadable_tts_audio: false,
    };
  }

  return {
    configured: false,
    provider_name: configuredName || null,
    mode_available: false,
    message:
      'No external AI video rendering provider is configured on this server. Mode A (Browser-Based Interactive Educational Video) is active and works without paid video APIs.',
    downloadable_tts_audio: false,
  };
}

function recordJob(job: VideoRenderJob): VideoRenderJob {
  if (renderJobs.size >= MAX_JOBS) {
    const oldestKey = renderJobs.keys().next().value;
    if (oldestKey) renderJobs.delete(oldestKey);
  }
  renderJobs.set(job.job_id, job);
  return job;
}

export function createVideoRenderJob(plan: VideoPlanResult, requestedMode: 'browser' | 'external'): VideoRenderJob {
  const now = new Date().toISOString();
  const jobId = `vid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  if (requestedMode === 'external') {
    const status = getExternalVideoProviderStatus();
    if (!status.configured || !status.mode_available) {
      return recordJob({
        job_id: jobId,
        mode: 'external',
        status: 'unavailable',
        topic: plan.topic,
        created_at: now,
        updated_at: now,
        message: status.message,
        fallback_mode: 'browser',
        video_url: null,
        provider_name: status.provider_name,
      });
    }
  }

  return recordJob({
    job_id: jobId,
    mode: 'browser',
    status: 'ready',
    topic: plan.topic,
    created_at: now,
    updated_at: now,
    message: 'Browser-based educational video scenes are ready for playback with live SVG visuals, captions, and optional speech narration.',
    fallback_mode: null,
    video_url: null,
    provider_name: 'labtouch-browser-renderer',
    plan,
  });
}

export function getVideoRenderJob(jobId: string): VideoRenderJob | null {
  if (!jobId || typeof jobId !== 'string') return null;
  return renderJobs.get(jobId.trim()) || null;
}
