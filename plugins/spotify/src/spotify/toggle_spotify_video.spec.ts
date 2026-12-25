import { describe, expect, it, vi } from 'vitest';

import { buildFakePlatformSession } from './build_fake_platform_session';
import { SpotifyVideoUnavailableError } from './spotify_video_unavailable_error';
import { toggleSpotifyVideo } from './toggle_spotify_video';

function buildSession(signals: readonly string[] | null) {
	const player = {
		getState: () => Promise.resolve({ signals }),
		sendSignal: vi.fn((_signal: string) => Promise.resolve()),
	};
	const { session } = buildFakePlatformSession({ PlayerAPI: player });
	return { session, player };
}

describe('toggleSpotifyVideo', () => {
	it('should switch to the video when the audio plays', async () => {
		const { session, player } = buildSession(['switch-to-video']);

		await toggleSpotifyVideo(session);

		expect(player.sendSignal).toHaveBeenCalledExactlyOnceWith(
			'switch-to-video'
		);
	});

	it('should switch to the audio when the video plays', async () => {
		const { session, player } = buildSession(['switch-to-audio']);

		await toggleSpotifyVideo(session);

		expect(player.sendSignal).toHaveBeenCalledExactlyOnceWith(
			'switch-to-audio'
		);
	});

	it('should throw a video unavailable error and send nothing when the track cannot be switched', async () => {
		const { session, player } = buildSession(null);

		await expect(toggleSpotifyVideo(session)).rejects.toThrow(
			SpotifyVideoUnavailableError
		);
		expect(player.sendSignal).not.toHaveBeenCalled();
	});
});
