import { describe, expect, it, vi } from 'vitest';

import { buildFakePlatformSession } from './build_fake_platform_session';
import { setSpotifyVolume } from './set_spotify_volume';
import { SpotifyVolumeNotAppliedError } from './spotify_volume_not_applied_error';

function buildSession(options: Readonly<{ readsBeforeApplied: number }>) {
	let requested = 0.8;
	let reads = 0;
	const playback = {
		setVolume: vi.fn((volume: number) => {
			requested = volume;
			return Promise.resolve();
		}),
		getVolume: vi.fn(() => {
			reads += 1;
			return Promise.resolve(
				reads > options.readsBeforeApplied ? requested : 0.8
			);
		}),
	};
	const { session } = buildFakePlatformSession({ PlaybackAPI: playback });
	return { session, playback };
}

describe('setSpotifyVolume', () => {
	it('should set the volume and resolve once Spotify reports it', async () => {
		const { session, playback } = buildSession({ readsBeforeApplied: 2 });

		await setSpotifyVolume(0.3)(session);

		expect(playback.setVolume).toHaveBeenCalledWith(0.3);
		expect(playback.getVolume).toHaveBeenCalledTimes(3);
	});

	it('should throw a volume not applied error when Spotify never reports it', async () => {
		const { session } = buildSession({
			readsBeforeApplied: Number.POSITIVE_INFINITY,
		});

		await expect(setSpotifyVolume(0.3)(session)).rejects.toThrow(
			SpotifyVolumeNotAppliedError
		);
	});
});
