import { z } from 'zod';

import { runPlatformScript } from './run_platform_script';
import { SpotifyEvaluationError } from './spotify_evaluation_error';
import { SpotifyMediaSignals } from './spotify_media_signals';
import { SpotifyServices } from './spotify_services';
import type { SpotifySession } from './spotify_session';
import { SpotifyVideoUnavailableError } from './spotify_video_unavailable_error';

const TOGGLE_VIDEO_BODY = `
	const player = resolve(${JSON.stringify(SpotifyServices.player)});
	const signals = (await player.getState()).signals ?? [];
	const signal = ${JSON.stringify([SpotifyMediaSignals.switchToAudio, SpotifyMediaSignals.switchToVideo])}.find((candidate) => signals.includes(candidate));
	if (signal === undefined) { return { isAvailable: false }; }
	await player.sendSignal(signal);
	return { isAvailable: true };
`;

const outcomeSchema = z.object({ isAvailable: z.boolean() });

/**
 * Switches the current track from its audio to its music video, or back.
 * Rejects with `SpotifyVideoUnavailableError` when the track cannot be switched.
 */
export async function toggleSpotifyVideo(
	session: SpotifySession
): Promise<void> {
	const outcome = outcomeSchema.safeParse(
		await runPlatformScript(session, TOGGLE_VIDEO_BODY)
	);
	if (!outcome.success) {
		throw new SpotifyEvaluationError({
			reason: 'the video script returned an unexpected value',
			cause: outcome.error,
		});
	}
	if (!outcome.data.isAvailable) {
		throw new SpotifyVideoUnavailableError();
	}
}
