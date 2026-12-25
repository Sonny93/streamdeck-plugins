import { z } from 'zod';

import { runPlatformScript } from './run_platform_script';
import type { SpotifyCommand } from './spotify_command';
import { SpotifyEvaluationError } from './spotify_evaluation_error';
import { SpotifyServices } from './spotify_services';
import { SpotifyVolumeNotAppliedError } from './spotify_volume_not_applied_error';

const APPLIED_TOLERANCE = 0.005;
const APPLIED_POLL_MILLISECONDS = 20;
const APPLIED_TIMEOUT_MILLISECONDS = 1_000;

const outcomeSchema = z.object({ isApplied: z.boolean() });

function buildBody(volume: number): string {
	return `
		const playback = resolve(${JSON.stringify(SpotifyServices.playback)});
		const volume = ${JSON.stringify(volume)};
		await playback.setVolume(volume);
		const deadline = Date.now() + ${APPLIED_TIMEOUT_MILLISECONDS};
		while (Math.abs((await playback.getVolume()) - volume) > ${APPLIED_TOLERANCE}) {
			if (Date.now() >= deadline) { return { isApplied: false }; }
			await new Promise((done) => setTimeout(done, ${APPLIED_POLL_MILLISECONDS}));
		}
		return { isApplied: true };
	`;
}

/**
 * Builds the command that moves Spotify's own volume slider (0 to 1), and resolves only once Spotify reports the new level,
 * since it applies it after answering. Rejects with `SpotifyVolumeNotAppliedError` when it never does.
 */
export function setSpotifyVolume(volume: number): SpotifyCommand {
	return async (session) => {
		const outcome = outcomeSchema.safeParse(
			await runPlatformScript(session, buildBody(volume))
		);
		if (!outcome.success) {
			throw new SpotifyEvaluationError({
				reason: 'the volume script returned an unexpected value',
				cause: outcome.error,
			});
		}
		if (!outcome.data.isApplied) {
			throw new SpotifyVolumeNotAppliedError({ volume });
		}
	};
}
